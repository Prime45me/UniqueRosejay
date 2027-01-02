/*
 * Order, enquiry and reservation emails, over real HTTP against a real PostgreSQL database and local stand-ins for Resend and Paystack.
 *
 *   TEST_DATABASE_URL=postgresql://…/uniquerosejay_test npm run test:emails -w apps/server
 *
 * Writes only to the target *_test database and removes what it creates (admin tables are truncated).
 */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import { hashPassword } from '../admin/passwords.js';
import { FAKE_SECRET, startFakePaystack } from './fakePaystack.js';
import { FAKE_RESEND_KEY, startFakeResend } from './fakeResend.js';
import { Browser, createChecks, requireTestDatabase, runScript, startServer } from './support.js';

const TEST_DB = requireTestDatabase();
const PORT = 6100 + Math.floor(Math.random() * 90);
const API = `http://127.0.0.1:${PORT}/api`;
const DOMAIN = 'urj-emails.invalid';
const ORIGIN = 'http://localhost:3010';
const { check, passed } = createChecks();
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function main() {
  const paystack = await startFakePaystack();
  const resend = await startFakeResend();
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    MEDIA_PROVIDER: 'local',
    DATABASE_URL: TEST_DB,
    PORT: String(PORT),
    NODE_ENV: 'test',
    CORS_ORIGINS: ORIGIN,
    STORE_SHOW_DEMO_PRODUCTS: 'false',
    STORE_ORDERS_ENABLED: 'true',
    HOTEL_RESERVATIONS_ENABLED: 'true',
    APARTMENT_RESERVATIONS_ENABLED: 'true',
    PAYSTACK_SECRET_KEY: FAKE_SECRET,
    PAYSTACK_TEST_ORIGIN: paystack.origin,
    PAYMENT_HOLD_MINUTES: '60',
    RESEND_API_KEY: FAKE_RESEND_KEY,
    RESEND_TEST_ORIGIN: resend.origin,
    EMAIL_FROM: 'Unique RoseJay <orders@mail.example.com>'
  };
  const migrated = await runScript(env, 'src/db/migrate.ts');
  assert.equal(migrated.status, 0, migrated.stderr || migrated.stdout);

  const db = new pg.Client({ connectionString: TEST_DB });
  await db.connect();
  const startedAt = (await db.query('SELECT now() AS now')).rows[0].now as Date;
  const mine = `(SELECT id FROM orders WHERE contact_email LIKE '%@${DOMAIN}')`;
  const cleanUp = async () => {
    await db.query('TRUNCATE admin_audit_logs, admin_sessions, admin_users RESTART IDENTITY CASCADE');
    await db.query(`DELETE FROM notification_outbox WHERE event_reference IN (SELECT reference FROM orders WHERE contact_email LIKE '%@${DOMAIN}')`);
    await db.query(`DELETE FROM notification_outbox WHERE event_reference IN (SELECT reference FROM customer_enquiries WHERE email LIKE '%@${DOMAIN}')`);
    await db.query(`DELETE FROM customer_enquiries WHERE email LIKE '%@${DOMAIN}'`);
    for (const owner of ['hotel', 'apartment']) {
      await db.query(`DELETE FROM notification_outbox WHERE event_reference IN (SELECT reference FROM ${owner}_reservations WHERE guest_email LIKE '%@${DOMAIN}')`);
      await db.query(`DELETE FROM ${owner}_reservation_status_history WHERE reservation_id IN (SELECT id FROM ${owner}_reservations WHERE guest_email LIKE '%@${DOMAIN}')`);
      await db.query(`DELETE FROM ${owner}_reservations WHERE guest_email LIKE '%@${DOMAIN}'`);
      await db.query(`DELETE FROM ${owner}s WHERE slug = 'email-test-stay'`);
    }
    await db.query(`DELETE FROM stock_adjustments WHERE order_id IN ${mine} OR product_id IN (SELECT id FROM products WHERE slug LIKE 'email-test-%')`);
    for (const table of ['payments', 'order_fulfilment_history', 'order_status_history', 'order_items']) await db.query(`DELETE FROM ${table} WHERE order_id IN ${mine}`);
    await db.query(`DELETE FROM orders WHERE contact_email LIKE '%@${DOMAIN}'`);
    await db.query(`DELETE FROM products WHERE slug LIKE 'email-test-%'`);
    await db.query('DELETE FROM carts WHERE created_at >= $1', [startedAt]);
    await db.query(`UPDATE site_settings SET delivery_charge = NULL, tax_percent = NULL, primary_currency = 'GHS', staff_alert_email = NULL, contact_email = NULL`);
  };
  await cleanUp();

  const password = `Mail8-${randomBytes(9).toString('hex')}!Q`;
  await db.query('INSERT INTO admin_users (email, full_name, password_hash, role) VALUES ($1, $2, $3, $4)', [`super@${DOMAIN}`, 'Email super', await hashPassword(password), 'super_admin']);
  const category = (await db.query(`SELECT id FROM product_categories WHERE slug = 'wigs'`)).rows[0]?.id as string;
  assert.ok(category, 'the test database needs its seeded categories');

  const server = await startServer(env, PORT);
  try {
    const admin = new Browser(API);
    assert.equal((await admin.call('POST', '/admin/auth/login', { email: `super@${DOMAIN}`, password })).status, 200);
    const tag = randomBytes(4).toString('hex');
    const product = await admin.call('POST', '/admin/store/products', {
      categoryId: category, name: 'Silk <b>& lace</b> wig', slug: `email-test-${tag}`, currency: 'GHS', basePrice: '600.00', isPublished: true,
      options: [{ key: 'size', label: 'Size', display: 'pill', values: [{ value: 'M' }] }],
      initialVariant: { sku: `MAIL-${tag.toUpperCase()}`, optionValues: { size: 'M' }, stockQuantity: 100 }
    });
    assert.equal(product.status, 201, JSON.stringify(product.json));
    const variantId = (await db.query('SELECT id FROM product_variants WHERE product_id = $1', [product.data.id])).rows[0].id as string;

    const save = async (body: Record<string, unknown>) => {
      const res = await admin.call('PATCH', '/admin/settings', body);
      assert.equal(res.status, 200, JSON.stringify(res.json));
      await sleep(1100); // settings are re-read at most once a second
      return res.data;
    };
    const order = async (name = 'Ama Mensah', notes?: string) => {
      const guest = new Browser(API);
      assert.equal((await guest.call('POST', '/store/cart/items', { variantId, quantity: 2 })).status, 201);
      const { total } = (await guest.call('GET', '/store/cart/quote?method=delivery')).data;
      const body = {
        idempotencyKey: randomUUID(), contact: { name, email: `buyer@${DOMAIN}`, phone: '+233 20 000 0000' }, fulfilmentMethod: 'delivery',
        address: { line1: '1 Test Street', locality: 'Accra', countryCode: 'GH' }, ...(notes ? { notes } : {}), ...(total ? { expectedTotal: total } : {})
      };
      const res = await guest.call('POST', '/store/orders', body);
      assert.equal(res.status, 201, JSON.stringify(res.json));
      return { guest, body, reference: res.data.reference as string };
    };
    const open = async ({ guest, reference }: { guest: Browser; reference: string }) => {
      const res = await guest.call('POST', `/store/orders/${reference}/pay`, undefined, { origin: ORIGIN });
      assert.equal(res.status, 200, JSON.stringify(res.json));
      return (res.data.url as string).split('/').pop()!;
    };
    const webhook = async (reference: string) => {
      const body = JSON.stringify({ event: 'charge.success', data: { reference } });
      const res = await fetch(`${API}/store/payments/paystack/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-paystack-signature': paystack.sign(body) }, body });
      await res.arrayBuffer();
      assert.equal(res.status, 200);
    };
    const queue = async (reference: string) =>
      (await db.query('SELECT notification_type AS type, delivery_status AS status, attempt_count AS attempts, failure_message AS failure, recipient_address AS recipient FROM notification_outbox WHERE event_reference = $1 ORDER BY id', [reference])).rows;
    const states = async (reference: string) => (await queue(reference)).map((row) => `${row.type} ${row.status}`);
    /** Waits until nothing is waiting for this order, as the server sends by itself a second later. */
    const settled = async (reference: string) => {
      for (let n = 0; n < 60; n += 1) {
        const rows = await queue(reference);
        if (rows.length && rows.every((row) => row.status !== 'PENDING')) return;
        await sleep(200);
      }
      assert.fail(`emails still waiting: ${JSON.stringify(await queue(reference))}`);
    };
    const mail = (reference: string) => resend.inbox.filter((email) => email.subject.includes(reference));
    const send = async () => {
      const res = await runScript(env, 'src/emails/send.ts');
      assert.equal(res.status, 0, res.stderr);
      return res.stdout + res.stderr;
    };
    const due = (reference: string) => db.query(`UPDATE notification_outbox SET updated_at = now() - interval '1 day' WHERE event_reference = $1`, [reference]);

    console.log('Order requests');
    await check('without a staff address the customer is emailed and the alert is recorded as not sent', async () => {
      const { reference } = await order();
      await settled(reference);
      assert.deepEqual(await states(reference), ['ORDER_RECEIVED SENT', 'STAFF_ORDER_RECEIVED NOT_CONFIGURED']);
      const [email] = mail(reference);
      assert.deepEqual([email.from, email.to, email.reply_to], ['Unique RoseJay <orders@mail.example.com>', [`buyer@${DOMAIN}`], undefined]);
      assert.match(email.text, /No payment has been taken/);
      assert.match(email.text, /To be confirmed/);
      assert.match(email.text, /does not receive replies/);
    });
    await check('customer and staff emails carry the right details, with everything escaped', async () => {
      const saved = await save({ staffAlertEmail: `staff@${DOMAIN}`, contactEmail: `hello@${DOMAIN}` });
      assert.equal(saved.emailReady, true);
      const { reference, guest, body } = await order('Visit <a href="https://evil.example">here</a>', 'Call <script>alert(1)</script>');
      // A repeated submission is the same order and sends nothing more.
      assert.ok([200, 201].includes((await guest.call('POST', '/store/orders', body)).status));
      await settled(reference);
      const emails = mail(reference);
      assert.equal(emails.length, 2);
      const customer = emails.find((email) => email.to[0] === `buyer@${DOMAIN}`)!;
      const staff = emails.find((email) => email.to[0] === `staff@${DOMAIN}`)!;
      assert.deepEqual([customer.reply_to, staff.reply_to], [`hello@${DOMAIN}`, `buyer@${DOMAIN}`]);
      assert.match(customer.text, /^Hello,$/m);
      assert.equal(/evil\.example|Call /.test(customer.html + customer.text), false, 'a customer email repeats no free text');
      assert.match(staff.text, new RegExp(`${ORIGIN}/admin/store/orders/${reference}`));
      assert.match(staff.text, /1 Test Street, Accra, GH/);
      for (const email of emails) {
        assert.equal(/<script|<b>|evil\.example">/.test(email.html), false);
        assert.equal(/undefined|null|NaN|\{\{|\$\{/.test(email.html + email.text + email.subject), false);
        assert.match(email.text, /GHS 1,200\.00/);
      }
    });

    console.log('Enquiries');
    await check('an enquiry is confirmed to the visitor and emailed to staff, escaped, and a staff reply goes to the visitor', async () => {
      const res = await new Browser(API).call('POST', '/store/enquiries', {
        name: 'Kofi <b>Owusu</b>', email: `visitor@${DOMAIN}`, category: 'Hotels', message: 'Is breakfast <script>alert(1)</script> included?\nThank you.', website: ''
      });
      assert.equal(res.status, 201, JSON.stringify(res.json));
      const reference = res.data.reference as string;
      for (let n = 0; n < 60 && (await queue(reference)).some((row) => row.status === 'PENDING'); n += 1) await sleep(200);
      assert.deepEqual(await states(reference), ['CUSTOMER_ENQUIRY_RECEIVED SENT', 'STAFF_CUSTOMER_ENQUIRY_RECEIVED SENT']);
      assert.equal(mail(reference).length, 2);
      const visitor = mail(reference).find((email) => email.to[0] === `visitor@${DOMAIN}`)!;
      assert.deepEqual([visitor.reply_to, visitor.subject], [`hello@${DOMAIN}`, `We have received your enquiry ${reference}`]);
      assert.match(visitor.text, /^Hello,$/m);
      assert.match(visitor.text, /About: Hotels/);
      assert.equal(/Owusu|breakfast|script/.test(visitor.html + visitor.text), false, 'the visitor email repeats no free text');
      assert.equal(/undefined|null|NaN/.test(visitor.html + visitor.text), false);
      const emails = mail(reference).filter((email) => email !== visitor);
      assert.deepEqual([emails[0].to, emails[0].reply_to, emails[0].subject], [[`staff@${DOMAIN}`], `visitor@${DOMAIN}`, `New Hotels enquiry ${reference}`]);
      assert.equal(/<script|<b>/.test(emails[0].html), false);
      assert.match(emails[0].text, /Is breakfast .* included\?\nThank you\./);
      const { id } = (await db.query('SELECT id FROM customer_enquiries WHERE reference = $1', [reference])).rows[0];
      assert.ok(emails[0].text.includes(`${ORIGIN}/admin/enquiries/${id}`));
      const shown = async () => (await admin.call('GET', '/admin/notifications')).data.events.filter((event: any) => event.reference === reference).map((event: any) => event.emailFailed);
      assert.deepEqual(await shown(), [false], 'the bell lists it once');
      await db.query(`UPDATE notification_outbox SET delivery_status = 'FAILED' WHERE event_reference = $1 AND notification_type LIKE 'STAFF%'`, [reference]);
      assert.deepEqual(await shown(), [true]);
    });

    console.log('Reservation requests');
    for (const owner of ['hotel', 'apartment'] as const) {
      await check(`a ${owner} request emails the guest and staff; a decision emails the guest`, async () => {
        await db.query(`INSERT INTO ${owner}s (name, slug, location, summary, description, is_published) VALUES ('Test & Stay', 'email-test-stay', 'Accra', 'Summary', 'Description', true)`);
        const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
        const ask = async (offset: number) => {
          const res = await new Browser(API).call('POST', `/${owner}-reservations`, {
            idempotencyKey: randomUUID(), [`${owner}Slug`]: 'email-test-stay', checkIn: day(offset), checkOut: day(offset + 2), guests: 2,
            contact: { name: 'Esi Boateng', email: `guest@${DOMAIN}`, phone: '+233 20 000 0000' }, specialRequests: 'Cot <script>alert(1)</script>', website: ''
          });
          assert.equal(res.status, 201, JSON.stringify(res.json));
          return res.data.reference as string;
        };
        const reference = await ask(10);
        await settled(reference);
        const event = `${owner.toUpperCase()}_RESERVATION`;
        assert.deepEqual(await states(reference), [`${event}_RECEIVED SENT`, `STAFF_${event}_RECEIVED SENT`]);
        const [guest, staff] = [`guest@${DOMAIN}`, `staff@${DOMAIN}`].map((to) => mail(reference).find((email) => email.to[0] === to)!);
        assert.deepEqual([guest.reply_to, staff.reply_to], [`hello@${DOMAIN}`, `guest@${DOMAIN}`]);
        assert.match(guest.text, /^Hello Esi,$/m);
        assert.match(guest.text, /not yet a confirmed booking/);
        assert.match(guest.text, /: Test & Stay$/m);
        assert.equal(guest.text.includes('Cot'), false, 'a guest email repeats no free text');
        assert.match(staff.text, /Cot <script>/);
        const { id } = (await db.query(`SELECT id FROM ${owner}_reservations WHERE reference = $1`, [reference])).rows[0];
        assert.ok(staff.text.includes(`${ORIGIN}/admin/${owner}s/reservations/${id}`));
        const decide = (target: string, status: string) => admin.call('PATCH', `/admin/${owner}-reservations/${target}`, { status, note: 'Private reason' });
        assert.equal((await decide(id, 'IN_REVIEW')).status, 200);
        assert.equal((await queue(reference)).length, 2, 'starting a review sends nothing');
        const confirmed = await decide(id, 'CONFIRMED');
        assert.equal(confirmed.data.emailReady, true);
        await settled(reference);
        assert.match(mail(reference).at(-1)!.subject, /^Your stay is confirmed/);
        assert.equal((await decide(id, 'CANCELLED')).status, 200);
        await settled(reference);
        assert.match(mail(reference).at(-1)!.subject, /has been cancelled$/);
        const other = await ask(20);
        const otherId = (await db.query(`SELECT id FROM ${owner}_reservations WHERE reference = $1`, [other])).rows[0].id;
        assert.equal((await decide(otherId, 'DECLINED')).status, 200);
        await settled(other);
        assert.match(mail(other).at(-1)!.subject, /^We could not accept/);
        const all = [...mail(reference), ...mail(other)];
        assert.equal(all.length, 7);
        for (const email of all) {
          assert.equal(/<script|Private reason|undefined|null|Invalid/.test(email.html), false);
          assert.equal(/Private reason|undefined|null|Invalid/.test(email.text + email.subject), false);
        }
        const events = (await admin.call('GET', '/admin/notifications')).data.events.filter((item: any) => item.reference === reference);
        assert.deepEqual(events.map((item: any) => item.type), [`${event}_CANCELLED`, `${event}_CONFIRMED`, `${event}_RECEIVED`]);
      });
    }

    console.log('Paid orders');
    await save({ deliveryCharge: '30', taxPercent: '15' });
    await check('nothing is sent before payment; a paid order sends one email each, however often it is reported', async () => {
      const placed = await order();
      const id = await open(placed);
      assert.deepEqual(await queue(placed.reference), []);
      paystack.pay(id);
      await Promise.all([1, 2, 3].map(() => webhook(id)));
      await settled(placed.reference);
      assert.deepEqual(await states(placed.reference), ['ORDER_PAID SENT', 'STAFF_ORDER_PAID SENT']);
      const emails = mail(placed.reference);
      assert.equal(emails.length, 2);
      const customer = emails.find((email) => email.to[0] === `buyer@${DOMAIN}`)!;
      assert.match(customer.text, /^Hello Ama,$/m);
      assert.match(customer.text, /Total: GHS 1,410\.00/);
      assert.match(customer.text, /test payment\. No real money/);
      const detail = (await admin.call('GET', `/admin/store/orders/${placed.reference}`)).data;
      assert.deepEqual(detail.emails.map((email: any) => [email.type, email.status]), [['STAFF_ORDER_PAID', 'SENT'], ['ORDER_PAID', 'SENT']]);
      assert.equal(JSON.stringify((await placed.guest.call('GET', `/store/orders/${placed.reference}`)).data).includes(`staff@${DOMAIN}`), false);

      assert.equal((await admin.call('POST', `/admin/store/orders/${placed.reference}/status`, { status: 'CANCELLED' })).status, 200);
      await settled(placed.reference);
      assert.match(mail(placed.reference).at(-1)!.text, /about your refund/);
    });
    await check('an unpaid order that runs out tells the customer; late money alerts staff only', async () => {
      const placed = await order();
      const id = await open(placed);
      await db.query(`WITH o AS (UPDATE orders SET created_at = created_at - interval '61 minutes' WHERE reference = $1 RETURNING id)
                      UPDATE payments p SET created_at = p.created_at - interval '61 minutes', checked_at = NULL FROM o WHERE p.order_id = o.id`, [placed.reference]);
      assert.equal((await runScript(env, 'src/payments/expire.ts')).status, 0);
      await send();
      assert.deepEqual(await states(placed.reference), ['ORDER_NOT_PAID SENT']);
      paystack.pay(id);
      await webhook(id);
      await settled(placed.reference);
      assert.deepEqual(await states(placed.reference), ['ORDER_NOT_PAID SENT', 'STAFF_PAYMENT_CHECK SENT']);
      assert.deepEqual(mail(placed.reference).at(-1)!.to, [`staff@${DOMAIN}`]);
    });

    console.log('Problems');
    await check('while Resend is down the payment still counts, and the emails go out later, once', async () => {
      const placed = await order();
      const id = await open(placed);
      resend.state.refuse = { status: 503, name: 'application_error' };
      paystack.pay(id);
      await webhook(id);
      await sleep(1800);
      assert.equal((await db.query('SELECT payment_status FROM orders WHERE reference = $1', [placed.reference])).rows[0].payment_status, 'PAID');
      const waiting = await queue(placed.reference);
      assert.ok(waiting.some((row) => row.status === 'PENDING' && row.failure === 'Resend refused the email (503, application_error).'), JSON.stringify(waiting));
      resend.state.refuse = null;
      await due(placed.reference);
      await Promise.all([send(), send()]);
      await settled(placed.reference);
      assert.equal(mail(placed.reference).length, 2);
      // Two databases can share one Resend account, so the keys must not depend on row numbers alone.
      assert.ok(mail(placed.reference).every((email) => email.key.includes(placed.reference)));
      assert.ok((await queue(placed.reference)).every((row) => row.failure === null));
    });
    await check('a refused address fails at once, and endless failures stop', async () => {
      resend.state.refuse = { status: 422, name: 'validation_error' };
      const placed = await order();
      paystack.pay(await open(placed));
      await webhook([...paystack.transactions.keys()].at(-1)!);
      await settled(placed.reference);
      assert.deepEqual(await states(placed.reference), ['ORDER_PAID FAILED', 'STAFF_ORDER_PAID FAILED']);
      resend.state.refuse = { status: 429, name: 'daily_quota_exceeded' };
      await db.query(`UPDATE notification_outbox SET delivery_status = 'PENDING', attempt_count = 6, updated_at = now() - interval '1 day' WHERE event_reference = $1`, [placed.reference]);
      await send();
      await send();
      assert.deepEqual(await states(placed.reference), ['ORDER_PAID FAILED', 'STAFF_ORDER_PAID FAILED']);
      const before = resend.state.requests;
      resend.state.refuse = null;
      await due(placed.reference);
      await send();
      assert.equal(resend.state.requests, before);
    });
    await check('the admin bell lists each event once, newest first, marks failed emails, and needs a sign-in', async () => {
      assert.equal((await new Browser(API).call('GET', '/admin/notifications')).status, 401);
      const { events } = (await admin.call('GET', '/admin/notifications')).data;
      const orders = (await db.query(`SELECT reference FROM orders WHERE contact_email = $1`, [`buyer@${DOMAIN}`])).rows.map((row) => row.reference);
      const shown = events.filter((event: any) => orders.includes(event.reference));
      assert.deepEqual(shown.map((event: any) => event.type), [
        'STAFF_ORDER_PAID', 'STAFF_ORDER_PAID', 'STAFF_PAYMENT_CHECK', 'ORDER_NOT_PAID', 'ORDER_CANCELLED', 'STAFF_ORDER_PAID', 'STAFF_ORDER_RECEIVED', 'STAFF_ORDER_RECEIVED'
      ]);
      assert.deepEqual(shown.map((event: any) => event.emailFailed), [true, ...Array(7).fill(false)]);
      assert.ok(shown.every((event: any) => event.href === `/admin/store/orders/${event.reference}`));
      assert.equal(JSON.stringify(events).includes('@'), false, 'no customer details');
    });
    await check('events recorded earlier without email, and other kinds of event, are never sent', async () => {
      const { rows } = await db.query(`INSERT INTO notification_outbox (notification_type, event_reference, recipient_address, template_id, delivery_status)
        SELECT t, 'URJ-OLDEVENT', $1, 'x', s FROM (VALUES ('ORDER_PAID', 'NOT_CONFIGURED'), ('UNKNOWN_EVENT', 'PENDING')) AS v(t, s) RETURNING id`, [`old@${DOMAIN}`]);
      try {
        const before = resend.state.requests;
        await send();
        assert.equal(resend.state.requests, before);
      } finally {
        await db.query('DELETE FROM notification_outbox WHERE id = ANY($1)', [rows.map((row) => row.id)]);
      }
    });
    await check('the key and email addresses are never logged, and wrong settings stop the server', async () => {
      assert.equal(server.log().includes(FAKE_RESEND_KEY), false);
      assert.equal(server.log().includes(`@${DOMAIN}`), false);
      const refused = async (extra: NodeJS.ProcessEnv, name: string) => {
        const res = await runScript({ ...env, ...extra }, 'src/emails/send.ts');
        return res.status !== 0 && res.stderr.includes(name) && !res.stderr.includes('wrong-key');
      };
      assert.deepEqual(
        await Promise.all([refused({ RESEND_API_KEY: 'wrong-key' }, 'RESEND_API_KEY'), refused({ EMAIL_FROM: 'orders' }, 'EMAIL_FROM'), refused({ NODE_ENV: 'development' }, 'RESEND_TEST_ORIGIN')]),
        [true, true, true]
      );
    });
  } finally {
    await server.stop();
    await cleanUp();
    await db.end();
    await paystack.stop();
    await resend.stop();
  }
  console.log(`\n${passed()} checks passed`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
