import type { PoolClient } from 'pg';
import { env } from '../config/env.js';
import { pool } from '../db/client.js';
import { loadSettings } from '../settings/settings.js';
import { APARTMENTS, HOTELS, type StayDivision } from '../stays/division.js';
import { EmailError, sendEmail } from './resend.js';
import { renderEnquiryEmail, renderEnquiryReceivedEmail, renderOrderEmail, renderStayEmail, type EmailEnquiry, type EmailOrder, type EmailStay, type StayEvent } from './templates.js';

/*
 * Emails about orders, enquiries and hotel or apartment reservation requests.
 *
 * An email is queued in notification_outbox inside the transaction that makes it true, so it exists only if the
 * change was saved, and a slow or failing email service can never stop an order or a payment. It is sent
 * shortly afterwards and retried for about a day. Without RESEND_API_KEY the event is recorded as
 * NOT_CONFIGURED and is never sent later.
 */

const ORDER_EMAILS = ['ORDER_RECEIVED', 'ORDER_PAID', 'ORDER_CANCELLED', 'ORDER_NOT_PAID', 'STAFF_ORDER_RECEIVED', 'STAFF_ORDER_PAID', 'STAFF_PAYMENT_CHECK'] as const;
export type OrderEmailType = (typeof ORDER_EMAILS)[number];
/** One email for the visitor and one for staff. The admin bell lists the visitor's event and marks it when either email fails. */
const ENQUIRY_EMAIL = 'CUSTOMER_ENQUIRY_RECEIVED';
const STAFF_ENQUIRY_EMAIL = `STAFF_${ENQUIRY_EMAIL}`;
/** One email per event for the guest, and one for staff about each new request. */
const STAY_EMAILS = new Map<string, { division: StayDivision; event: StayEvent; staff: boolean }>(
  [HOTELS, APARTMENTS].flatMap((division) => [
    ...(['RECEIVED', 'CONFIRMED', 'DECLINED', 'CANCELLED'] as const).map((event) => [`${division.event}_${event}`, { division, event, staff: false }] as const),
    [`STAFF_${division.event}_RECEIVED`, { division, event: 'RECEIVED', staff: true }] as const
  ])
);
const EMAILS = [...ORDER_EMAILS, ENQUIRY_EMAIL, STAFF_ENQUIRY_EMAIL, ...STAY_EMAILS.keys()];

/** Minutes to wait after each failed attempt. The last one ends within a day, while Resend still recognises repeats. */
const RETRY_MINUTES = [1, 5, 30, 120, 360, 720];

export async function queueOrderEmails(client: PoolClient, reference: string, ...types: OrderEmailType[]) {
  // The staff address is looked up when the email is sent, so a change in Settings applies at once.
  await client.query(
    `INSERT INTO notification_outbox (notification_type, event_reference, recipient_address, template_id, delivery_status)
     SELECT t, $1, CASE WHEN t LIKE 'STAFF%' THEN NULL ELSE (SELECT contact_email FROM orders WHERE reference = $1) END, lower(t), $3
       FROM unnest($2::text[]) AS t`,
    [reference, types, env.email ? 'PENDING' : 'NOT_CONFIGURED']
  );
  sendSoon();
}

export async function queueEnquiryEmails(client: PoolClient, reference: string, visitorEmail: string) {
  await queueBoth(client, ENQUIRY_EMAIL, reference, visitorEmail, true);
}

/** Queues the guest's email, and the staff one when the request is new. */
export async function queueStayEmails(client: PoolClient, division: StayDivision, event: StayEvent, reference: string, guestEmail: string) {
  await queueBoth(client, `${division.event}_${event}`, reference, guestEmail, event === 'RECEIVED');
}

/** The staff address is looked up when the email is sent, so a change in Settings applies at once. */
async function queueBoth(client: PoolClient, type: string, reference: string, customerEmail: string, tellStaff: boolean) {
  const status = env.email ? 'PENDING' : 'NOT_CONFIGURED';
  for (const [name, to] of [[type, customerEmail], ...(tellStaff ? [[`STAFF_${type}`, null]] : [])]) {
    await client.query(
      `INSERT INTO notification_outbox (notification_type, event_reference, recipient_address, template_id, delivery_status) VALUES ($1, $2, $3, lower($1), $4)`,
      [name, reference, to, status]
    );
  }
  sendSoon();
}

function sendSoon() {
  if (!env.email) return;
  // The caller commits in a moment. Anything missed here is picked up by the regular sweep.
  for (const delay of [1000, 10_000]) setTimeout(() => void deliverInBackground(), delay).unref();
}

export const deliverInBackground = () =>
  deliverEmails().catch((error) => console.error('Could not send queued emails:', (error as Error).message));

async function loadOrder(reference: string): Promise<EmailOrder | undefined> {
  const { rows } = await pool.query<EmailOrder>(
    `SELECT o.reference, o.payment_status, o.currency, o.items_subtotal::text, o.fulfilment_charge::text, o.tax_amount::text,
            round(o.items_subtotal + coalesce(o.fulfilment_charge, 0) + coalesce(o.tax_amount, 0), 2)::text AS total,
            o.contact_name, o.contact_email, o.contact_phone, f.label AS fulfilment_label,
            o.address_line1, o.address_line2, o.locality, o.administrative_area, o.postal_code, o.country_code, o.customer_notes,
            EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.id AND p.is_test AND p.status IN ('SUCCESS', 'REVIEW', 'REFUNDED')) AS is_test,
            (SELECT json_agg(json_build_object('name', i.product_name, 'options', i.option_values, 'quantity', i.quantity, 'total', i.line_total::text)
                             ORDER BY i.created_at, i.id) FROM order_items i WHERE i.order_id = o.id) AS items
       FROM orders o JOIN fulfilment_methods f ON f.code = o.fulfilment_method WHERE o.reference = $1`,
    [reference]
  );
  return rows[0];
}

async function loadEnquiry(reference: string): Promise<EmailEnquiry | undefined> {
  const { rows } = await pool.query<EmailEnquiry>('SELECT id, reference, name, email, phone, category, message FROM customer_enquiries WHERE reference = $1', [reference]);
  return rows[0];
}

async function loadStay({ owner }: StayDivision, reference: string): Promise<EmailStay | undefined> {
  const { rows } = await pool.query<EmailStay>(
    `SELECT id, reference, ${owner}_name AS listing, ${owner === 'hotel' ? 'room_type_name' : 'NULL'} AS room_type, check_in::text, check_out::text, guests,
            guest_name, guest_email, guest_phone, special_requests FROM ${owner}_reservations WHERE reference = $1`,
    [reference]
  );
  return rows[0];
}

/** The email for one queued row, with the address of the customer it is about. */
async function prepare(type: string, reference: string, canReply: boolean) {
  if (type === ENQUIRY_EMAIL || type === STAFF_ENQUIRY_EMAIL) {
    const enquiry = await loadEnquiry(reference);
    if (!enquiry) throw new EmailError('The enquiry no longer exists.', false);
    return { customer: enquiry.email, content: type === ENQUIRY_EMAIL ? renderEnquiryReceivedEmail(enquiry, canReply) : renderEnquiryEmail(enquiry) };
  }
  const stayEmail = STAY_EMAILS.get(type);
  if (stayEmail) {
    const stay = await loadStay(stayEmail.division, reference);
    if (!stay) throw new EmailError('The reservation request no longer exists.', false);
    return { customer: stay.guest_email, content: renderStayEmail(stayEmail.division.owner, stayEmail.event, stayEmail.staff, stay, canReply) };
  }
  const order = await loadOrder(reference);
  if (!order) throw new EmailError('The order no longer exists.', false);
  return { customer: order.contact_email, content: renderOrderEmail(type as OrderEmailType, order, canReply) };
}

let running: Promise<number> | null = null;

/** Sends what is due and returns how many were sent. Several servers can run this at once. */
export function deliverEmails(): Promise<number> {
  running ??= deliverDue().finally(() => {
    running = null;
  });
  return running;
}

async function deliverDue(): Promise<number> {
  if (!env.email) return 0;
  const { staffAlertEmail, contactEmail } = await loadSettings();
  let sent = 0;
  for (let n = 0; n < 50; n += 1) {
    // Claiming counts the attempt first, so a crash while sending leads to a later retry, not to a loop.
    const { rows } = await pool.query<{ id: string; notification_type: string; event_reference: string; recipient_address: string | null; attempt_count: number }>(
      `UPDATE notification_outbox SET attempt_count = attempt_count + 1, updated_at = now()
        WHERE id = (SELECT id FROM notification_outbox
                     WHERE delivery_status = 'PENDING' AND notification_type = ANY($1)
                       AND (attempt_count = 0 OR updated_at < now() - make_interval(mins => ($2::int[])[least(attempt_count, cardinality($2::int[]))]))
                     ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
        RETURNING id::text, notification_type, event_reference, recipient_address, attempt_count`,
      [EMAILS, RETRY_MINUTES]
    );
    const email = rows[0];
    if (!email) break;
    const finish = (status: string, to: string | null, failure: string | null) =>
      pool.query(
        `UPDATE notification_outbox SET delivery_status = $2, recipient_address = $3, failure_message = $4, updated_at = now(),
                delivered_at = CASE WHEN $2 = 'SENT' THEN now() END WHERE id = $1`,
        [email.id, status, to, failure]
      );

    const staff = email.notification_type.startsWith('STAFF_');
    const to = staff ? staffAlertEmail : email.recipient_address;
    if (!to) {
      await finish('NOT_CONFIGURED', null, 'No staff alert email is set in Settings.');
      continue;
    }
    try {
      const { customer, content } = await prepare(email.notification_type, email.event_reference, contactEmail !== null);
      const id = await sendEmail(
        { to, ...content, replyTo: staff ? customer : contactEmail },
        // The reference keeps keys from a local and a live database apart, as both can use one Resend account.
        `urj-${email.event_reference}-${email.id}`
      );
      await finish('SENT', to, null);
      sent += 1;
      console.log(`Email ${email.id} (${email.notification_type}) sent: ${id}`);
    } catch (error) {
      const known = error instanceof EmailError;
      const message = known ? error.message : 'The email could not be prepared.';
      const giveUp = (known && !error.retry) || email.attempt_count > RETRY_MINUTES.length;
      console.error(`Email ${email.id} (${email.notification_type}) ${giveUp ? 'failed' : 'will be retried'}: ${known ? message : (error as Error).message}`);
      await finish(giveUp ? 'FAILED' : 'PENDING', to, message);
      // A limit, a wrong key or an outage affects every email, so leave the rest for later.
      if (known && error.retry) break;
    }
  }
  return sent;
}

/** What the admin order page shows about an order's emails. */
export async function listOrderEmails(reference: string, db: Pick<PoolClient, 'query'> = pool) {
  const { rows } = await db.query<{ notification_type: string; recipient_address: string | null; delivery_status: string; failure_message: string | null; created_at: Date; delivered_at: Date | null }>(
    `SELECT notification_type, recipient_address, delivery_status, failure_message, created_at, delivered_at
       FROM notification_outbox WHERE event_reference = $1 AND notification_type = ANY($2) ORDER BY id DESC`,
    [reference, ORDER_EMAILS]
  );
  return rows.map((row) => ({
    type: row.notification_type,
    recipient: row.recipient_address,
    status: row.delivery_status,
    failure: row.failure_message,
    createdAt: row.created_at.toISOString(),
    deliveredAt: row.delivered_at?.toISOString() ?? null
  }));
}
