/*
 * Online payment for Store orders, over real HTTP against a real PostgreSQL database and a local Paystack stand-in.
 *
 *   TEST_DATABASE_URL=postgresql://…/uniquerosejay_test npm run test:payments -w apps/server
 *
 * Writes only to the target *_test database and removes what it creates (admin tables are truncated).
 */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import { hashPassword } from '../admin/passwords.js';
import { FAKE_SECRET, startFakePaystack } from './fakePaystack.js';
import { Browser, createChecks, requireTestDatabase, runScript, startServer } from './support.js';

const TEST_DB = requireTestDatabase();
const PORT = 5900 + Math.floor(Math.random() * 90);
const API = `http://127.0.0.1:${PORT}/api`;
const DOMAIN = 'urj-payments.invalid';
const ORIGIN = 'http://localhost:3010';
const { check, passed } = createChecks();

async function main() {
  const paystack = await startFakePaystack();
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    MEDIA_PROVIDER: 'local',
    DATABASE_URL: TEST_DB,
    PORT: String(PORT),
    NODE_ENV: 'test',
    CORS_ORIGINS: ORIGIN,
    STORE_SHOW_DEMO_PRODUCTS: 'false',
    STORE_ORDERS_ENABLED: 'true',
    PAYSTACK_SECRET_KEY: FAKE_SECRET,
    PAYSTACK_TEST_ORIGIN: paystack.origin,
    PAYMENT_HOLD_MINUTES: '60'
  };
  const migrated = await runScript(env, 'src/db/migrate.ts');
  assert.equal(migrated.status, 0, migrated.stderr || migrated.stdout);

  const db = new pg.Client({ connectionString: TEST_DB });
  await db.connect();
  const startedAt = (await db.query('SELECT now() AS now')).rows[0].now as Date;
  const mine = `(SELECT id FROM orders WHERE contact_email LIKE '%@${DOMAIN}')`;
  const cleanUp = async () => {
    await db.query('TRUNCATE admin_audit_logs, admin_sessions, admin_users RESTART IDENTITY CASCADE');
    await db.query(`DELETE FROM stock_adjustments WHERE order_id IN ${mine} OR product_id IN (SELECT id FROM products WHERE slug LIKE 'payment-test-%')`);
    for (const table of ['payments', 'order_fulfilment_history', 'order_status_history', 'order_items']) await db.query(`DELETE FROM ${table} WHERE order_id IN ${mine}`);
    await db.query(`DELETE FROM orders WHERE contact_email LIKE '%@${DOMAIN}'`);
    await db.query(`DELETE FROM products WHERE slug LIKE 'payment-test-%'`);
    await db.query('DELETE FROM carts WHERE created_at >= $1', [startedAt]);
    await db.query(`UPDATE site_settings SET delivery_charge = NULL, tax_percent = NULL, primary_currency = 'GHS'`);
  };
  await cleanUp();

  const password = `Pay8-${randomBytes(9).toString('hex')}!Q`;
  for (const [name, role] of [['super', 'super_admin'], ['reader', 'admin']]) {
    await db.query('INSERT INTO admin_users (email, full_name, password_hash, role) VALUES ($1, $2, $3, $4)', [`${name}@${DOMAIN}`, `Payment ${name}`, await hashPassword(password), role]);
  }
  const category = (await db.query(`SELECT id FROM product_categories WHERE slug = 'wigs'`)).rows[0]?.id as string;
  assert.ok(category, 'the test database needs its seeded categories');

  const server = await startServer(env, PORT);
  try {
    const admin = new Browser(API);
    const reader = new Browser(API);
    assert.equal((await admin.call('POST', '/admin/auth/login', { email: `super@${DOMAIN}`, password })).status, 200);
    assert.equal((await reader.call('POST', '/admin/auth/login', { email: `reader@${DOMAIN}`, password })).status, 200);

    const makeProduct = async (currency: string, basePrice: string) => {
      const tag = randomBytes(4).toString('hex');
      const res = await admin.call('POST', '/admin/store/products', {
        categoryId: category, name: `Payment item ${tag}`, slug: `payment-test-${tag}`, currency, basePrice, isPublished: true,
        options: [{ key: 'size', label: 'Size', display: 'pill', values: [{ value: 'M' }] }],
        initialVariant: { sku: `PAY-${tag.toUpperCase()}`, optionValues: { size: 'M' }, stockQuantity: 100 }
      });
      assert.equal(res.status, 201, JSON.stringify(res.json));
      return (await db.query('SELECT id FROM product_variants WHERE product_id = $1', [res.data.id])).rows[0].id as string;
    };
    const cedi = await makeProduct('GHS', '33.35');
    const dollar = await makeProduct('USD', '20');
    const stock = async () => (await db.query('SELECT stock_quantity FROM product_variants WHERE id = $1', [cedi])).rows[0].stock_quantity as number;
    const setCharges = async (deliveryCharge: string, taxPercent: string) => {
      const res = await admin.call('PATCH', '/admin/settings', { deliveryCharge, taxPercent });
      assert.equal(res.status, 200, JSON.stringify(res.json));
      await new Promise((done) => setTimeout(done, 1100)); // settings are re-read at most once a second
      return res.data;
    };
    const shopper = async (variantId = cedi, quantity = 2) => {
      const guest = new Browser(API);
      assert.equal((await guest.call('POST', '/store/cart/items', { variantId, quantity })).status, 201);
      return guest;
    };
    const address = { line1: '1 Test Street', locality: 'Accra', countryCode: 'GH' };
    const submit = (guest: Browser, extra: Record<string, unknown> = {}) =>
      guest.call('POST', '/store/orders', {
        idempotencyKey: randomUUID(), contact: { name: 'Pay Tester', email: `buyer@${DOMAIN}`, phone: '+233 20 000 0000' }, fulfilmentMethod: 'delivery', address, ...extra
      });
    const placeOrder = async () => {
      const guest = await shopper();
      const { total } = (await guest.call('GET', '/store/cart/quote?method=delivery')).data;
      const res = await submit(guest, { expectedTotal: total });
      assert.equal(res.status, 201, JSON.stringify(res.json));
      return { guest, reference: res.data.reference as string };
    };
    const pay = (guest: Browser, reference: string, headers = {}) => guest.call('POST', `/store/orders/${reference}/pay`, undefined, headers);
    const open = async (guest: Browser, reference: string) => {
      const res = await pay(guest, reference, { origin: ORIGIN });
      assert.equal(res.status, 200, JSON.stringify(res.json));
      return (res.data.url as string).split('/').pop()!;
    };
    const row = async (reference: string) => (await db.query('SELECT * FROM orders WHERE reference = $1', [reference])).rows[0];
    const payments = async (reference: string) => (await db.query('SELECT p.* FROM payments p JOIN orders o ON o.id = p.order_id WHERE o.reference = $1 ORDER BY p.created_at', [reference])).rows;
    const notes = async (reference: string) => (await db.query('SELECT note FROM order_status_history h JOIN orders o ON o.id = h.order_id WHERE o.reference = $1 ORDER BY h.id', [reference])).rows.map((r) => r.note as string);
    const webhook = async (event: string, data: unknown, secret?: string) => {
      const body = JSON.stringify({ event, data });
      const res = await fetch(`${API}/store/payments/paystack/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-paystack-signature': paystack.sign(body, secret) }, body });
      await res.arrayBuffer();
      return res.status;
    };
    const forgetChecks = () => db.query('UPDATE payments SET checked_at = NULL');
    const expire = async () => {
      const res = await runScript(env, 'src/payments/expire.ts');
      assert.equal(res.status, 0, res.stderr);
      return res.stdout + res.stderr;
    };
    const age = (reference: string, minutes: number) =>
      db.query(`WITH o AS (UPDATE orders SET created_at = created_at - make_interval(mins => $2) WHERE reference = $1 RETURNING id)
                UPDATE payments p SET created_at = p.created_at - make_interval(mins => $2), checked_at = NULL FROM o WHERE p.order_id = o.id`, [reference, minutes]);

    const guestView = async ({ guest, reference }: { guest: Browser; reference: string }) => (await guest.call('GET', `/store/orders/${reference}`)).data;

    console.log('Charges');
    await check('without a delivery charge and tax, checkout stays an unpaid order request', async () => {
      const guest = await shopper();
      const quote = (await guest.call('GET', '/store/cart/quote?method=delivery')).data;
      assert.deepEqual([quote.onlinePayment, quote.total], [false, null]);
      const res = await submit(guest);
      assert.deepEqual([res.status, res.data.paymentStatus], [201, 'NOT_REQUESTED']);
      const order = await row(res.data.reference);
      assert.deepEqual([order.fulfilment_charge, order.tax_amount], [null, null]);
      assert.equal((await pay(guest, res.data.reference)).status, 409);
      assert.equal((await new Browser(API).call('GET', '/site')).data.onlinePaymentOpen, false);
    });
    await check('only a super administrator sets them, and wrong values are refused', async () => {
      assert.equal((await reader.call('PATCH', '/admin/settings', { deliveryCharge: '1' })).status, 403);
      for (const bad of [{ deliveryCharge: '-1' }, { deliveryCharge: '1.234' }, { taxPercent: '101' }, { taxPercent: 'abc' }, { taxPercent: '100.01' }]) {
        assert.equal((await admin.call('PATCH', '/admin/settings', bad)).status, 400, JSON.stringify(bad));
      }
      const saved = await setCharges('30.5', '12.5');
      assert.deepEqual([saved.deliveryCharge, saved.taxPercent, saved.paystackReady, saved.paystackTest], ['30.50', '12.50', true, true]);
      assert.equal(JSON.stringify(saved).includes('sk_'), false);
      assert.equal((await new Browser(API).call('GET', '/site')).data.onlinePaymentOpen, true);
    });
    await check('the quote adds delivery only when an address is needed, and rounds tax to the pesewa', async () => {
      const guest = await shopper();
      // 66.70 × 12.5% = 8.3375 → 8.34
      const delivery = (await guest.call('GET', '/store/cart/quote?method=delivery')).data;
      assert.deepEqual([delivery.fulfilmentCharge.amount, delivery.taxAmount.amount, delivery.total], ['30.50', '8.34', { amount: '105.54', currency: 'GHS' }]);
      const collection = (await guest.call('GET', '/store/cart/quote?method=collection')).data;
      assert.deepEqual([Number(collection.fulfilmentCharge.amount), collection.total.amount], [0, '75.04']);
    });
    await check('a basket in another currency stays an order request', async () => {
      const guest = await shopper(dollar);
      assert.equal((await guest.call('GET', '/store/cart/quote?method=delivery')).data.onlinePayment, false);
      assert.equal((await submit(guest)).data.paymentStatus, 'NOT_REQUESTED');
    });
    await check('an order needs the exact total the customer was shown', async () => {
      const guest = await shopper();
      const before = await stock();
      for (const expectedTotal of [undefined, { amount: '1.00', currency: 'GHS' }, { amount: '105.54', currency: 'USD' }]) {
        const res = await submit(guest, { expectedTotal });
        assert.deepEqual([res.status, res.json.error.details], [409, { reason: 'total_changed' }]);
      }
      assert.equal(await stock(), before);
      assert.equal((await guest.call('GET', '/store/cart')).data.itemCount, 2);
    });

    console.log('Paying');
    await check('opening payment sends the stored total in pesewas and reuses an open page', async () => {
      const { guest, reference } = await placeOrder();
      const order = await row(reference);
      assert.deepEqual([order.payment_status, order.status, Number(order.fulfilment_charge), Number(order.tax_amount)], ['AWAITING_PAYMENT', 'PENDING_REVIEW', 30.5, 8.34]);
      const opened = await Promise.all([open(guest, reference), open(guest, reference)]);
      assert.equal(opened[0], opened[1]);
      const sent = paystack.transactions.get(opened[0])!;
      assert.deepEqual([sent.amount, sent.currency, sent.email, sent.callback_url], [10554, 'GHS', `buyer@${DOMAIN}`, `${ORIGIN}/store/orders/${reference}`]);
      assert.equal((await payments(reference)).length, 1);
    });
    await check('only the browser that placed the order can open its payment, from our own website', async () => {
      const { guest, reference } = await placeOrder();
      assert.equal((await pay(new Browser(API), reference)).status, 404);
      assert.equal((await pay(guest, reference, { origin: 'https://evil.example' })).status, 403);
    });
    await check('returning unpaid leaves the order open; returning paid marks it paid once', async () => {
      const { guest, reference } = await placeOrder();
      const id = await open(guest, reference);
      let view = (await guest.call('GET', `/store/orders/${reference}?reference=${id}&trxref=${id}`)).data;
      assert.deepEqual([view.paymentStatus, view.payment.canPay, view.total.amount], ['AWAITING_PAYMENT', true, '105.54']);
      paystack.pay(id);
      await forgetChecks();
      view = (await guest.call('GET', `/store/orders/${reference}`)).data;
      assert.deepEqual([view.paymentStatus, view.payment.canPay, view.payment.isTest, view.status], ['PAID', false, true, 'PENDING_REVIEW']);
      assert.equal(await webhook('charge.success', { reference: id }), 200);
      assert.equal((await notes(reference)).filter((note) => note.includes('confirmed by Paystack')).length, 1);
      assert.equal((await pay(guest, reference)).json.error.details.reason, 'already_paid');
      const detail = (await admin.call('GET', `/admin/store/orders/${reference}`)).data;
      assert.deepEqual([detail.paymentStatus, detail.payments[0].status, detail.payments[0].channel, detail.payments[0].isTest], ['PAID', 'SUCCESS', 'mobile_money', true]);
      assert.equal((await admin.call('GET', '/admin/store/orders?stage=paid_to_process')).data.some((o: any) => o.reference === reference), true);
    });
    await check('a signed webhook marks an order paid; a forged or unsupported one changes nothing', async () => {
      const { guest, reference } = await placeOrder();
      const id = await open(guest, reference);
      // Correctly signed, but Paystack itself does not say the money arrived.
      assert.equal(await webhook('charge.success', { reference: id, status: 'success', amount: 10554 }), 200);
      assert.equal((await row(reference)).payment_status, 'AWAITING_PAYMENT');
      paystack.pay(id);
      assert.equal(await webhook('charge.success', { reference: id }, 'sk_test_wrong'), 401);
      assert.equal((await row(reference)).payment_status, 'AWAITING_PAYMENT');
      assert.equal(await webhook('charge.success', { reference: 'URJ-UNKNOWN-1' }), 200);
      assert.deepEqual(await Promise.all([1, 2, 3].map(() => webhook('charge.success', { reference: id }))), [200, 200, 200]);
      assert.equal((await row(reference)).payment_status, 'PAID');
      assert.equal((await notes(reference)).filter((note) => note.includes('Paystack')).length, 1);
    });
    await check('a wrong amount or currency is never accepted as payment', async () => {
      for (const wrong of [{ amount: 100 }, { currency: 'USD' }]) {
        const { guest, reference } = await placeOrder();
        const id = await open(guest, reference);
        paystack.pay(id, wrong);
        await webhook('charge.success', { reference: id });
        assert.deepEqual([(await row(reference)).payment_status, (await payments(reference))[0].status], ['AWAITING_PAYMENT', 'REVIEW']);
        const view = (await guest.call('GET', `/store/orders/${reference}`)).data;
        assert.equal(view.payment.underReview, true);
      }
    });
    await check('a failed payment can be tried again on a new page', async () => {
      const { guest, reference } = await placeOrder();
      const first = await open(guest, reference);
      paystack.transactions.get(first)!.status = 'failed';
      await forgetChecks();
      assert.equal((await guest.call('GET', `/store/orders/${reference}`)).data.payment.failed, true);
      const second = await open(guest, reference);
      assert.notEqual(second, first);
      paystack.pay(second);
      await webhook('charge.success', { reference: second });
      assert.equal((await row(reference)).payment_status, 'PAID');
      paystack.pay(first);
      await webhook('charge.success', { reference: first });
      assert.match((await notes(reference)).at(-1)!, /second payment .* Refund/);
    });
    await check('if Paystack is down the order is kept and can be paid later', async () => {
      const { guest, reference } = await placeOrder();
      paystack.state.down = true;
      const res = await pay(guest, reference);
      assert.deepEqual([res.status, res.json.error.code], [502, 'PAYMENT_UNAVAILABLE']);
      assert.equal(JSON.stringify(res.json).includes('sk_test'), false);
      assert.equal((await guest.call('GET', `/store/orders/${reference}`)).data.payment.canPay, true);
      paystack.state.down = false;
      await open(guest, reference);
    });

    console.log('Unpaid orders, cancellation and refunds');
    await check('an unpaid order is cancelled after its holding time and its stock returns once', async () => {
      const before = await stock();
      const { guest, reference } = await placeOrder();
      await open(guest, reference);
      assert.equal(await stock(), before - 2);
      assert.ok(!(await expire()).includes(reference), 'too early');
      await age(reference, 61);
      paystack.state.down = true;
      assert.ok((await expire()).includes('was not checked'));
      assert.equal((await row(reference)).status, 'PENDING_REVIEW', 'kept while Paystack cannot be asked');
      paystack.state.down = false;
      assert.ok((await expire()).includes(reference));
      await expire();
      assert.deepEqual([(await row(reference)).status, await stock()], ['CANCELLED', before]);
      assert.equal((await pay(guest, reference)).json.error.details.reason, 'not_payable');
    });
    await check('the clean-up never cancels an order that was paid, is being paid or was not paid online', async () => {
      const paid = await placeOrder();
      paystack.pay(await open(paid.guest, paid.reference));
      const busy = await placeOrder();
      paystack.transactions.get(await open(busy.guest, busy.reference))!.status = 'pending';
      const request = (await submit(await shopper(dollar))).data.reference;
      for (const reference of [paid.reference, busy.reference, request]) await age(reference, 61);
      await expire();
      assert.deepEqual([(await row(paid.reference)).payment_status, (await row(paid.reference)).status], ['PAID', 'PENDING_REVIEW']);
      assert.equal((await row(busy.reference)).status, 'PENDING_REVIEW');
      assert.equal((await guestView(busy)).payment.inProgress, true);
      assert.equal((await row(request)).status, 'PENDING_REVIEW');
    });
    await check('money that arrives after cancellation is recorded and stays in the work queue until refunded', async () => {
      const { guest, reference } = await placeOrder();
      const id = await open(guest, reference);
      assert.equal((await admin.call('POST', `/admin/store/orders/${reference}/status`, { status: 'CANCELLED' })).status, 200);
      paystack.pay(id);
      await webhook('charge.success', { reference: id });
      assert.deepEqual([(await row(reference)).payment_status, (await row(reference)).status], ['PAID', 'CANCELLED']);
      const queue = async () => (await admin.call('GET', '/admin/store/orders?stage=paid_to_process')).data.some((o: any) => o.reference === reference);
      assert.equal(await queue(), true);
      paystack.transactions.get(id)!.status = 'reversed';
      await webhook('refund.processed', { transaction_reference: id });
      assert.equal((await row(reference)).payment_status, 'REFUNDED');
      assert.equal(await queue(), false);
      await webhook('refund.processed', { transaction_reference: id });
      assert.equal((await notes(reference)).filter((note) => note.includes('refunded')).length, 1);
    });
    await check('only a cancelled test order can be deleted, and only then can its product', async () => {
      const variant = await makeProduct('GHS', '10');
      const product = (await db.query('SELECT product_id FROM product_variants WHERE id = $1', [variant])).rows[0].product_id as string;
      const guest = await shopper(variant);
      const { total } = (await guest.call('GET', '/store/cart/quote?method=delivery')).data;
      const { reference } = (await submit(guest, { expectedTotal: total })).data;
      const path = `/admin/store/orders/${reference}`;
      const left = async () => (await db.query('SELECT stock_quantity FROM product_variants WHERE id = $1', [variant])).rows[0].stock_quantity;
      const remove = (browser = admin, url = path) => browser.call('DELETE', url, undefined, { origin: ORIGIN });

      assert.match((await remove()).json.error.message, /Only orders paid in Paystack test mode/, 'no payment attempt: may be a real request');
      const id = await open(guest, reference);
      paystack.pay(id);
      await webhook('charge.success', { reference: id });
      assert.match((await remove()).json.error.message, /Cancel this test order first/);
      const blocked = await remove(admin, `/admin/store/products/${product}`);
      assert.equal(blocked.status, 409);
      assert.ok(blocked.json.error.message.includes(reference), 'says which test order is in the way');
      assert.equal((await admin.call('POST', `${path}/status`, { status: 'CANCELLED' })).status, 200);
      assert.equal(await left(), 100);

      await db.query('UPDATE payments SET is_test = false WHERE reference = $1', [id]);
      assert.equal((await remove()).status, 409, 'a real payment is never deleted');
      assert.match((await remove(admin, `/admin/store/products/${product}`)).json.error.message, /part of past orders/);
      await db.query('UPDATE payments SET is_test = true WHERE reference = $1', [id]);
      assert.equal((await remove(reader)).status, 403);
      assert.equal((await remove(new Browser(API))).status, 401);
      assert.equal((await admin.call('DELETE', path, undefined, { origin: 'https://evil.example' })).status, 403);

      assert.equal((await remove()).status, 200);
      assert.equal(await row(reference), undefined);
      assert.equal((await db.query('SELECT 1 FROM notification_outbox WHERE event_reference = $1', [reference])).rowCount, 0);
      assert.equal(await left(), 100, 'deleting does not change stock');
      const log = (await db.query(`SELECT metadata FROM admin_audit_logs WHERE action = 'order.test_deleted'`)).rows;
      assert.deepEqual([log.length, log[0].metadata.reference, JSON.stringify(log).includes('buyer@')], [1, reference, false]);
      assert.equal(await webhook('charge.success', { reference: id }), 200, 'a late message about it is harmless');
      assert.equal((await remove()).status, 404);
      assert.equal((await remove(admin, `/admin/store/products/${product}`)).status, 200);
    });
    await check('the secret key is never logged', () => {
      assert.equal(server.log().includes(FAKE_SECRET), false);
    });
    console.log('Configuration');
    await check('a live key outside production, a malformed key and a test address elsewhere stop the server', async () => {
      const refused = async (extra: NodeJS.ProcessEnv) => {
        const res = await runScript({ ...env, ...extra }, 'src/payments/expire.ts');
        return res.status !== 0 && /PAYSTACK_/.test(res.stderr) && !res.stderr.includes('sk_live_abc');
      };
      assert.deepEqual(await Promise.all([refused({ PAYSTACK_SECRET_KEY: 'sk_live_abc123' }), refused({ PAYSTACK_SECRET_KEY: 'pk_test_abc123' }), refused({ NODE_ENV: 'development' })]), [true, true, true]);
    });
  } finally {
    await server.stop();
    await cleanUp();
    await db.end();
    await paystack.stop();
  }
  console.log(`\n${passed()} checks passed`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
