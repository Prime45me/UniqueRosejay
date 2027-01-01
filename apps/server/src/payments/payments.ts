import { randomBytes } from 'node:crypto';
import type { PoolClient } from 'pg';
import { env } from '../config/env.js';
import { pool } from '../db/client.js';
import { queueOrderEmails } from '../emails/outbox.js';
import { ApiError } from '../lib/http.js';
import { settings } from '../settings/settings.js';
import { hasPaymentTables } from './tables.js';
import { restockOrder } from '../store/restock.js';
import { initializeTransaction, PaystackError, verifyTransaction, type PaystackTransaction } from './paystack.js';

/*
 * Store payments.
 *
 *  - Checkout asks for payment only when Paystack is configured, a super administrator has set both the delivery
 *    charge and the tax, and the basket is priced in the main currency. Otherwise an order stays a request.
 *  - An order becomes PAID only after this server asks Paystack about the transaction and the amount and currency
 *    match. The customer's return to the website and the webhook only prompt that check; neither is believed.
 *  - Every change locks the order first and then its payment, so a webhook, a returning customer and the
 *    clean-up can overlap without recording anything twice.
 *  - An unpaid order holds stock for PAYMENT_HOLD_MINUTES. It is then cancelled and its stock is restored.
 */

/** Currencies Paystack can settle. Whether an account may use one depends on its country. */
const PAYSTACK_CURRENCIES = new Set(['GHS', 'NGN', 'USD', 'ZAR', 'KES', 'XOF']);
/** Paystack still has the payment in progress, for example a mobile money prompt waiting for approval. */
const IN_PROGRESS = new Set(['ongoing', 'pending', 'processing', 'queued']);
/** After this, a new payment page is opened instead of returning to the earlier one. */
const PAGE_HOURS = 12;

export async function canPayOnline(currency: string | null): Promise<boolean> {
  const { deliveryCharge, taxPercent, primaryCurrency } = settings();
  return (
    env.paystack !== null &&
    deliveryCharge !== null &&
    taxPercent !== null &&
    currency !== null &&
    currency.trim() === primaryCurrency &&
    PAYSTACK_CURRENCIES.has(primaryCurrency) &&
    (await hasPaymentTables())
  );
}

/** SQL for the amounts of an order, shared by the quote and the order itself so that they always agree. */
export const chargesSql = (subtotal: string, needsAddress: string, delivery: string, taxPercent: string) => {
  const fulfilment = `(CASE WHEN ${needsAddress} THEN ${delivery}::numeric ELSE 0 END)`;
  const tax = `round(${subtotal} * ${taxPercent}::numeric / 100, 2)`;
  return { fulfilment, tax, total: `round(${subtotal} + ${fulfilment} + ${tax}, 2)` };
};

interface PaymentRow {
  id: string;
  order_id: string;
  reference: string;
  status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'ABANDONED' | 'REVIEW' | 'REFUNDED';
  subunits: string;
  currency: string;
  authorization_url: string;
  reusable: boolean;
}

const PAYMENT_COLUMNS = `id, order_id, reference, status, (amount * 100)::bigint::text AS subunits, currency, authorization_url,
  created_at > now() - interval '${PAGE_HOURS} hours' AS reusable`;

async function inTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

/** Records what Paystack says about one payment. Safe to repeat. */
async function applyResult(paymentId: string, orderId: string, result: PaystackTransaction) {
  await inTransaction(async (client) => {
    const order = (await client.query<{ reference: string; status: string; payment_status: string }>('SELECT reference, status, payment_status FROM orders WHERE id = $1 FOR UPDATE', [orderId])).rows[0];
    const payment = (await client.query<PaymentRow>(`SELECT ${PAYMENT_COLUMNS} FROM payments WHERE id = $1 FOR UPDATE`, [paymentId])).rows[0];
    const note = (text: string) =>
      client.query(`INSERT INTO order_status_history (order_id, status, note, changed_by) VALUES ($1, $2, $3, 'Paystack')`, [orderId, order.status, text]);
    const save = (status: PaymentRow['status']) =>
      client.query(
        `UPDATE payments SET status = $2, provider_status = $3, provider_id = $4, channel = $5, checked_at = now(),
                paid_at = CASE WHEN $2 IN ('SUCCESS', 'REVIEW') THEN coalesce(paid_at, $6::timestamptz, now()) ELSE paid_at END
          WHERE id = $1`,
        [paymentId, status, String(result.status).slice(0, 60), result.id == null ? null : String(result.id).slice(0, 60), result.channel?.slice(0, 60) ?? null, result.paid_at]
      );

    if (payment.status === 'REFUNDED' || payment.status === 'REVIEW') return;

    if (payment.status === 'SUCCESS') {
      if (result.status !== 'reversed') return void (await save('SUCCESS'));
      await save('REFUNDED');
      const other = await client.query(`SELECT 1 FROM payments WHERE order_id = $1 AND status = 'SUCCESS'`, [orderId]);
      if (!other.rowCount) await client.query(`UPDATE orders SET payment_status = 'REFUNDED' WHERE id = $1`, [orderId]);
      return void (await note(`Payment ${payment.reference} was refunded or reversed in Paystack.`));
    }

    if (result.status !== 'success') {
      // Only a pending payment can still fail; an earlier decision to give up on it stays.
      return void (await save(payment.status === 'PENDING' && (result.status === 'failed' || result.status === 'reversed') ? 'FAILED' : payment.status));
    }
    if (String(result.amount) !== payment.subunits || result.currency !== payment.currency.trim()) {
      await save('REVIEW');
      await queueOrderEmails(client, order.reference, 'STAFF_PAYMENT_CHECK');
      return void (await note(`Payment ${payment.reference} does not match this order's total. Check it in Paystack before continuing.`));
    }
    await save('SUCCESS');
    if (order.payment_status === 'PAID') {
      await queueOrderEmails(client, order.reference, 'STAFF_PAYMENT_CHECK');
      return void (await note(`A second payment (${payment.reference}) was received. Refund it in Paystack.`));
    }
    await client.query(`UPDATE orders SET payment_status = 'PAID' WHERE id = $1`, [orderId]);
    if (order.status === 'CANCELLED') await queueOrderEmails(client, order.reference, 'STAFF_PAYMENT_CHECK');
    else await queueOrderEmails(client, order.reference, 'ORDER_PAID', 'STAFF_ORDER_PAID');
    await note(
      order.status === 'CANCELLED'
        ? `Payment ${payment.reference} arrived after this order was cancelled. Refund it in Paystack.`
        : `Payment ${payment.reference} confirmed by Paystack.`
    );
  });
}

/** Asks Paystack about one payment by its reference. Unknown references are ignored. */
export async function settlePayment(reference: string) {
  if (!(await hasPaymentTables())) return;
  const { rows } = await pool.query<{ id: string; order_id: string }>('SELECT id, order_id FROM payments WHERE reference = $1', [reference]);
  if (!rows[0]) return;
  const result = await verifyTransaction(reference);
  if (result && result.reference === reference) await applyResult(rows[0].id, rows[0].order_id, result);
}

/**
 * Brings an order's open payments up to date, at most every few seconds. This is what confirms a payment when
 * no webhook can arrive, such as on a developer's computer. If Paystack cannot be reached, nothing changes.
 */
export async function refreshOrderPayments(orderReference: string) {
  if (!env.paystack || !(await hasPaymentTables())) return;
  const { rows } = await pool.query<{ reference: string }>(
    `UPDATE payments p SET checked_at = now() FROM orders o
      WHERE o.id = p.order_id AND o.reference = $1
        AND (p.status = 'PENDING' OR (p.status = 'SUCCESS' AND o.status = 'CANCELLED'))
        AND (p.checked_at IS NULL OR p.checked_at < now() - interval '3 seconds')
      RETURNING p.reference`,
    [orderReference]
  );
  for (const { reference } of rows) {
    await settlePayment(reference).catch((error) => {
      if (!(error instanceof PaystackError)) throw error;
      console.error(error.message);
    });
  }
}

/** Opens a payment page for an order and returns its address. The caller has already checked who is asking. */
export async function startPayment(orderReference: string, origin: string): Promise<string> {
  if (!env.paystack || !(await hasPaymentTables())) throw new ApiError(503, 'PAYMENT_UNAVAILABLE', 'Online payment is not available at the moment.');
  // The customer may already have paid on the earlier page.
  await refreshOrderPayments(orderReference);
  const isTest = env.paystack.isTest;
  try {
    return await inTransaction(async (client) => {
      const { rows } = await client.query<{ id: string; status: string; payment_status: string; contact_email: string; currency: string; total: string; subunits: string }>(
        `SELECT id, status, payment_status, contact_email, currency, total::text, (total * 100)::bigint::text AS subunits
           FROM (SELECT o.*, round(o.items_subtotal + coalesce(o.fulfilment_charge, 0) + coalesce(o.tax_amount, 0), 2) AS total
                   FROM orders o WHERE o.reference = $1 FOR UPDATE) o`,
        [orderReference]
      );
      const order = rows[0];
      if (!order) throw ApiError.notFound('Order not found');
      if (order.payment_status === 'PAID') throw ApiError.conflict('This order is already paid.', { reason: 'already_paid' });
      if (order.payment_status !== 'AWAITING_PAYMENT' || order.status === 'CANCELLED') {
        throw ApiError.conflict('This order can no longer be paid online.', { reason: 'not_payable' });
      }
      const open = (await client.query<PaymentRow & { is_test: boolean }>(`SELECT ${PAYMENT_COLUMNS}, is_test FROM payments WHERE order_id = $1 AND status = 'PENDING'`, [order.id])).rows[0];
      if (open?.reusable && open.is_test === isTest && open.subunits === order.subunits) return open.authorization_url;
      if (open) await client.query(`UPDATE payments SET status = 'ABANDONED' WHERE id = $1`, [open.id]);

      const reference = `${orderReference}-${randomBytes(5).toString('hex')}`;
      const url = await initializeTransaction({
        reference,
        email: order.contact_email,
        amount: Number(order.subunits),
        currency: order.currency.trim(),
        callbackUrl: `${origin}/store/orders/${orderReference}`,
        orderReference
      });
      await client.query(
        `INSERT INTO payments (order_id, reference, amount, currency, is_test, authorization_url) VALUES ($1, $2, $3, $4, $5, $6)`,
        [order.id, reference, order.total, order.currency, isTest, url]
      );
      return url;
    });
  } catch (error) {
    if (!(error instanceof PaystackError)) throw error;
    console.error(error.message);
    throw new ApiError(502, 'PAYMENT_UNAVAILABLE', 'We could not open the payment page. Your order is saved, so please try again.');
  }
}

/** What the customer's order page needs to know about payment. */
export async function paymentSummary(order: { id: string; status: string; payment_status: string }) {
  const awaiting = order.payment_status === 'AWAITING_PAYMENT' && order.status !== 'CANCELLED';
  const latest = (await hasPaymentTables())
    ? (
        await pool.query<{ status: string; provider_status: string | null; is_test: boolean }>(
          'SELECT status, provider_status, is_test FROM payments WHERE order_id = $1 ORDER BY created_at DESC LIMIT 1',
          [order.id]
        )
      ).rows[0]
    : undefined;
  return {
    canPay: awaiting && env.paystack !== null,
    inProgress: awaiting && latest?.status === 'PENDING' && IN_PROGRESS.has(latest.provider_status ?? ''),
    failed: awaiting && latest?.status === 'FAILED',
    underReview: awaiting && latest?.status === 'REVIEW',
    isTest: latest?.is_test ?? env.paystack?.isTest ?? false,
    holdMinutes: env.PAYMENT_HOLD_MINUTES
  };
}

export async function listOrderPayments(orderId: string, db: Pick<PoolClient, 'query'> = pool) {
  if (!(await hasPaymentTables())) return [];
  const { rows } = await db.query<{ reference: string; amount: string; currency: string; status: string; channel: string | null; is_test: boolean; paid_at: Date | null; created_at: Date }>(
    'SELECT reference, amount::text, currency, status, channel, is_test, paid_at, created_at FROM payments WHERE order_id = $1 ORDER BY created_at DESC',
    [orderId]
  );
  return rows.map((row) => ({
    reference: row.reference,
    amount: row.amount,
    currency: row.currency.trim(),
    status: row.status,
    channel: row.channel,
    isTest: row.is_test,
    paidAt: row.paid_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString()
  }));
}

/** Cancels orders that were never paid and puts their stock back. Returns the references cancelled. */
export async function expireUnpaidOrders(): Promise<string[]> {
  if (!env.paystack || !(await hasPaymentTables())) return [];
  const { rows } = await pool.query<{ id: string; reference: string }>(
    `SELECT o.id, o.reference FROM orders o
      WHERE o.payment_status = 'AWAITING_PAYMENT' AND o.status = 'PENDING_REVIEW'
        AND o.created_at < now() - make_interval(mins => $1)
        AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.id AND p.created_at >= now() - make_interval(mins => $1))
      ORDER BY o.created_at LIMIT 50`,
    [env.PAYMENT_HOLD_MINUTES]
  );
  const cancelled: string[] = [];
  for (const order of rows) {
    try {
      // The payment may have succeeded without us hearing about it. If Paystack cannot say, try again later.
      const open = await pool.query<{ reference: string }>(`SELECT reference FROM payments WHERE order_id = $1 AND status = 'PENDING'`, [order.id]);
      for (const { reference } of open.rows) await settlePayment(reference);
      const done = await inTransaction(async (client) => {
        const { rowCount } = await client.query(
          `SELECT 1 FROM orders WHERE id = $1 AND payment_status = 'AWAITING_PAYMENT' AND status = 'PENDING_REVIEW' FOR UPDATE SKIP LOCKED`,
          [order.id]
        );
        if (!rowCount) return false;
        const blocked = await client.query(
          `SELECT 1 FROM payments WHERE order_id = $1
              AND (created_at >= now() - make_interval(mins => $2) OR status = 'REVIEW'
                   OR (status = 'PENDING' AND provider_status = ANY($3) AND created_at > now() - interval '24 hours'))`,
          [order.id, env.PAYMENT_HOLD_MINUTES, [...IN_PROGRESS]]
        );
        if (blocked.rowCount) return false;
        await client.query(`UPDATE payments SET status = 'ABANDONED' WHERE order_id = $1 AND status = 'PENDING'`, [order.id]);
        await client.query(`UPDATE orders SET status = 'CANCELLED' WHERE id = $1`, [order.id]);
        await client.query(
          `INSERT INTO order_status_history (order_id, status, note) VALUES ($1, 'CANCELLED', 'Not paid in time; cancelled automatically and reserved stock restored.')`,
          [order.id]
        );
        await restockOrder(client, order, { id: null, label: 'Automatic (not paid)' });
        await queueOrderEmails(client, order.reference, 'ORDER_NOT_PAID');
        return true;
      });
      if (done) cancelled.push(order.reference);
    } catch (error) {
      console.error(`Unpaid order ${order.reference} was not checked:`, (error as Error).message);
    }
  }
  return cancelled;
}
