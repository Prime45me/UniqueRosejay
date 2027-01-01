/*
 * Basket, Buy Now, checkout and their admin results, over real HTTP against a real PostgreSQL database.
 *
 *   TEST_DATABASE_URL=postgresql://…/uniquerosejay_test npm run test:basket -w apps/server
 *
 * Writes only to the target *_test database and removes what it creates (admin tables are truncated).
 */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import { hashPassword } from '../admin/passwords.js';
import { Browser, createChecks, requireTestDatabase, runScript, startServer } from './support.js';

const TEST_DB = requireTestDatabase();
const PORT = 5600 + Math.floor(Math.random() * 90);
const API = `http://127.0.0.1:${PORT}/api`;
const DOMAIN = 'urj-basket.invalid';
const env: NodeJS.ProcessEnv = {
  ...process.env,
  MEDIA_PROVIDER: 'local',
  DATABASE_URL: TEST_DB,
  PORT: String(PORT),
  NODE_ENV: 'test',
  CORS_ORIGINS: 'http://localhost:3010',
  STORE_SHOW_DEMO_PRODUCTS: 'false',
  STORE_ORDERS_ENABLED: 'true'
};
const { check, passed } = createChecks();

async function main() {
  const migrated = await runScript(env, 'src/db/migrate.ts');
  assert.equal(migrated.status, 0, migrated.stderr || migrated.stdout);

  const db = new pg.Client({ connectionString: TEST_DB });
  await db.connect();
  const startedAt = (await db.query('SELECT now() AS now')).rows[0].now as Date;
  const mine = `(SELECT id FROM orders WHERE contact_email LIKE '%@${DOMAIN}')`;
  const dropFailure = async () => {
    await db.query('DROP TRIGGER IF EXISTS urj_basket_test_fail ON order_status_history');
    await db.query('DROP FUNCTION IF EXISTS urj_basket_test_fail()');
  };
  const cleanUp = async () => {
    await dropFailure();
    await db.query('TRUNCATE admin_audit_logs, admin_sessions, admin_users RESTART IDENTITY CASCADE');
    await db.query(`DELETE FROM stock_adjustments WHERE order_id IN ${mine} OR product_id IN (SELECT id FROM products WHERE slug LIKE 'basket-test-%')`);
    for (const table of ['order_fulfilment_history', 'order_status_history', 'order_items']) {
      await db.query(`DELETE FROM ${table} WHERE order_id IN ${mine}`);
    }
    await db.query(`DELETE FROM orders WHERE contact_email LIKE '%@${DOMAIN}'`);
    await db.query(`DELETE FROM products WHERE slug LIKE 'basket-test-%'`);
    await db.query('DELETE FROM carts WHERE created_at >= $1', [startedAt]);
  };
  await cleanUp();

  const password = `Bsk8-${randomBytes(9).toString('hex')}!Q`;
  await db.query('INSERT INTO admin_users (email, full_name, password_hash, role) VALUES ($1, $2, $3, $4)', [`super@${DOMAIN}`, 'Basket super', await hashPassword(password), 'super_admin']);
  const category = (await db.query(`SELECT id FROM product_categories WHERE slug = 'wigs'`)).rows[0]?.id as string;
  assert.ok(category, 'the test database needs its seeded categories');

  const server = await startServer(env, PORT);
  try {
    const admin = new Browser(API);
    assert.equal((await admin.call('POST', '/admin/auth/login', { email: `super@${DOMAIN}`, password })).status, 200);

    // ---- Fixtures through the real admin API.
    let count = 0;
    const makeProduct = async (stocks: Record<string, number>, basePrice = '10.10') => {
      count += 1;
      const tag = `${randomBytes(3).toString('hex')}${count}`;
      const [first, ...rest] = Object.entries(stocks);
      const sku = (size: string) => `BSK-${tag.toUpperCase()}-${size}`;
      const res = await admin.call('POST', '/admin/store/products', {
        categoryId: category, name: `Basket item ${tag}`, slug: `basket-test-${tag}`, currency: 'USD', basePrice, isPublished: true,
        options: [{ key: 'size', label: 'Size', display: 'pill', values: Object.keys(stocks).map((value) => ({ value })) }],
        initialVariant: { sku: sku(first[0]), optionValues: { size: first[0] }, stockQuantity: first[1] }
      });
      assert.equal(res.status, 201, JSON.stringify(res.json));
      for (const [size, stockQuantity] of rest) {
        const added = await admin.call('POST', `/admin/store/products/${res.data.id}/variants`, { sku: sku(size), optionValues: { size }, stockQuantity });
        assert.equal(added.status, 201, JSON.stringify(added.json));
      }
      const { rows } = await db.query('SELECT id, sku, option_values FROM product_variants WHERE product_id = $1', [res.data.id]);
      const variants = Object.fromEntries(rows.map((row) => [row.option_values.size, row.id as string]));
      return { id: res.data.id as string, name: `Basket item ${tag}`, variants, sku };
    };
    const stock = async (id: string) => (await db.query('SELECT stock_quantity FROM product_variants WHERE id = $1', [id])).rows[0].stock_quantity as number;
    const setStock = (id: string, n: number) => db.query('UPDATE product_variants SET stock_quantity = $2 WHERE id = $1', [id, n]);
    const setPrice = (productId: string, price: string) => db.query('UPDATE products SET base_price = $2 WHERE id = $1', [productId, price]);
    const add = (browser: Browser, variantId: string, quantity = 1, mode?: string) => browser.call('POST', '/store/cart/items', { variantId, quantity, mode });
    const basket = async (browser: Browser) => (await browser.call('GET', '/store/cart')).data;
    const lines = (cart: any) => cart.items.map((item: any) => [item.variant.id, item.quantity]);
    const order = (key: string, extra: Record<string, unknown> = {}) => ({
      idempotencyKey: randomUUID(),
      contact: { name: `Buyer ${key}`, email: `${key}@${DOMAIN}`, phone: '+44 20 5555 0142' },
      fulfilmentMethod: 'collection',
      ...extra
    });
    const ordersFor = async (key: string) => (await db.query('SELECT * FROM orders WHERE contact_email = $1', [`${key}@${DOMAIN}`])).rows;

    const main = await makeProduct({ A: 50, B: 50 });
    const other = await makeProduct({ A: 50 }, '4.05');
    const { A, B } = main.variants;

    console.log('Basket');
    await check('products and variants are separate lines with server-computed totals', async () => {
      const guest = new Browser(API);
      await add(guest, A, 2);
      await add(guest, B, 1);
      const res = await add(guest, other.variants.A, 3);
      assert.equal(res.status, 201);
      assert.deepEqual(lines(res.data), [[A, 2], [B, 1], [other.variants.A, 3]]);
      assert.deepEqual(res.data.items.map((item: any) => Number(item.lineTotal.amount)), [20.2, 10.1, 12.15]);
      assert.equal(Number(res.data.subtotal.amount), 42.45);
      assert.equal(res.data.itemCount, 6);
      assert.equal(res.data.canCheckout, true);
    });
    await check('Add to Basket adds to a line already there; quantities change; items are removed to empty', async () => {
      const guest = new Browser(API);
      await add(guest, A, 2);
      const added = (await add(guest, A, 1)).data;
      assert.deepEqual(lines(added), [[A, 3]]);
      const id = added.items[0].id;
      assert.deepEqual(lines((await guest.call('PATCH', `/store/cart/items/${id}`, { quantity: 1 })).data), [[A, 1]]);
      const emptied = await guest.call('DELETE', `/store/cart/items/${id}`);
      assert.deepEqual([emptied.status, emptied.data.items, emptied.data.subtotal, emptied.data.canCheckout], [200, [], null, false]);
      assert.equal((await guest.call('DELETE', `/store/cart/items/${id}`)).status, 404);
    });
    await check('the basket persists with its cookie, which every change renews', async () => {
      const guest = new Browser(API);
      const id = (await add(guest, A)).data.items[0].id;
      const res = await fetch(`${API}/store/cart/items/${id}`, { method: 'PATCH', headers: { 'content-type': 'application/json', cookie: guest.cookieHeader() }, body: '{"quantity":2}' });
      await res.arrayBuffer();
      const cookie = res.headers.getSetCookie().find((line) => line.startsWith('urj_cart='));
      assert.match(cookie ?? '', /Max-Age=2592000.*HttpOnly.*SameSite=Lax/i);
      assert.ok(cookie!.startsWith(`urj_cart=${guest.cookies.get('urj_cart')};`), 'the token itself does not change');
      const sameVisitor = new Browser(API);
      sameVisitor.cookies = new Map(guest.cookies);
      assert.deepEqual(lines(await basket(sameVisitor)), [[A, 2]]);
      assert.deepEqual((await basket(new Browser(API))).items, []);
    });
    await check('unknown, inactive, unpublished, archived and invalid items are refused', async () => {
      const hidden = await makeProduct({ A: 5, B: 5 });
      const guest = new Browser(API);
      assert.equal((await add(guest, randomUUID())).status, 404);
      await db.query('UPDATE product_variants SET is_active = false WHERE id = $1', [hidden.variants.A]);
      assert.equal((await add(guest, hidden.variants.A)).status, 404);
      await db.query('UPDATE products SET is_published = false WHERE id = $1', [hidden.id]);
      assert.equal((await add(guest, hidden.variants.B)).status, 404);
      await db.query('UPDATE products SET is_published = true, archived_at = now() WHERE id = $1', [hidden.id]);
      assert.equal((await add(guest, hidden.variants.B, 1, 'ensure')).status, 404);
      for (const body of [{ variantId: 'x' }, { variantId: A, quantity: 0 }, { variantId: A, quantity: 1.5 }, { variantId: A, quantity: 11 }, { variantId: A, mode: 'replace' }]) {
        assert.equal((await guest.call('POST', '/store/cart/items', body)).status, 400, JSON.stringify(body));
      }
      assert.deepEqual((await basket(guest)).items, []);
    });
    await check('stock that drops is flagged, blocks checkout, and can be reduced to what is left', async () => {
      const scarce = await makeProduct({ A: 5 });
      const guest = new Browser(API);
      const id = (await add(guest, scarce.variants.A, 5)).data.items[0].id;
      await setStock(scarce.variants.A, 2);
      const cart = await basket(guest);
      assert.deepEqual([cart.items[0].issues, cart.items[0].maxQuantity, cart.canCheckout], [['insufficient_stock'], 2, false]);
      const more = await add(guest, scarce.variants.A);
      assert.equal(more.status, 409);
      assert.match(more.json.error.message, /Only 2 available, and your basket already has 5/);
      const reduced = await guest.call('PATCH', `/store/cart/items/${id}`, { quantity: 2 });
      assert.deepEqual([reduced.status, reduced.data.canCheckout], [200, true]);
      await setStock(scarce.variants.A, 0);
      assert.deepEqual((await basket(guest)).items[0].issues, ['out_of_stock']);
    });
    await check('a product deactivated after it was added is flagged, blocks the order and can be removed', async () => {
      const gone = await makeProduct({ A: 5 });
      const guest = new Browser(API);
      await add(guest, A);
      await add(guest, gone.variants.A);
      await db.query('UPDATE products SET is_published = false WHERE id = $1', [gone.id]);
      const cart = await basket(guest);
      assert.deepEqual([cart.items[1].issues, cart.canCheckout], [['unavailable'], false]);
      const refused = await guest.call('POST', '/store/orders', order('gone'));
      assert.deepEqual([refused.status, refused.json.error.details[0].reason], [409, 'unavailable']);
      assert.equal((await guest.call('DELETE', `/store/cart/items/${cart.items[1].id}`)).data.canCheckout, true);
    });
    await check('an expired basket reads as empty, cannot be ordered, and adding starts a new one', async () => {
      const guest = new Browser(API);
      const id = (await add(guest, A)).data.items[0].id;
      const before = guest.cookies.get('urj_cart');
      await db.query(`UPDATE carts SET expires_at = now() - interval '1 minute' WHERE id = (SELECT cart_id FROM cart_items WHERE id = $1)`, [id]);
      assert.deepEqual((await basket(guest)).items, []);
      assert.deepEqual((await guest.call('PATCH', `/store/cart/items/${id}`, { quantity: 3 })).data.items, []);
      assert.equal((await guest.call('POST', '/store/orders', order('expired'))).status, 400);
      assert.deepEqual(lines((await add(guest, B)).data), [[B, 1]]);
      assert.notEqual(guest.cookies.get('urj_cart'), before);
    });

    console.log('Buy Now');
    await check('keeps existing items and adds the chosen option and quantity', async () => {
      const guest = new Browser(API);
      await add(guest, other.variants.A, 2);
      assert.deepEqual(lines((await add(guest, B, 3, 'ensure')).data), [[other.variants.A, 2], [B, 3]]);
    });
    await check('repeats and simultaneous repeats never add the item twice', async () => {
      const guest = new Browser(API);
      await add(guest, A, 2, 'ensure');
      await Promise.all(Array.from({ length: 6 }, () => add(guest, A, 2, 'ensure')));
      assert.deepEqual(lines(await basket(guest)), [[A, 2]]);
      assert.deepEqual(lines((await add(guest, A, 4, 'ensure')).data), [[A, 4]]);
      assert.deepEqual(lines((await add(guest, A, 1, 'ensure')).data), [[A, 4]], 'never lowers what the customer already chose');
    });
    await check('obeys the same stock rules', async () => {
      const scarce = await makeProduct({ A: 2, B: 0 });
      const guest = new Browser(API);
      assert.equal((await add(guest, scarce.variants.A, 3, 'ensure')).status, 409);
      assert.equal((await add(guest, scarce.variants.B, 1, 'ensure')).status, 409);
      assert.deepEqual((await basket(guest)).items, []);
    });

    console.log('Checkout');
    await check('invalid customer details are named, nothing is ordered and the basket is kept', async () => {
      const guest = new Browser(API);
      await add(guest, A, 2);
      const bad = await guest.call('POST', '/store/orders', order('invalid', { contact: { name: ' ', email: 'nope', phone: 'call me' } }));
      assert.equal(bad.status, 400);
      assert.deepEqual(bad.json.error.details.map((d: any) => d.path).sort(), ['contact.email', 'contact.name', 'contact.phone']);
      assert.equal((await guest.call('POST', '/store/orders', order('invalid', { fulfilmentMethod: 'delivery' }))).status, 400);
      assert.deepEqual(lines(await basket(guest)), [[A, 2]]);
      assert.equal((await ordersFor('invalid')).length, 0);
    });
    await check('a price changed since the customer saw it stops the order; the new total is accepted', async () => {
      const moving = await makeProduct({ A: 5 }, '20.00');
      const guest = new Browser(API);
      const shown = (await add(guest, moving.variants.A, 2)).data.subtotal;
      await setPrice(moving.id, '25.00');
      const body = order('price', { expectedSubtotal: shown });
      const refused = await guest.call('POST', '/store/orders', body);
      assert.deepEqual([refused.status, refused.json.error.details.reason], [409, 'total_changed']);
      assert.equal((await ordersFor('price')).length, 0);
      assert.equal(await stock(moving.variants.A), 5);
      const now = await basket(guest);
      assert.deepEqual([lines(now), Number(now.subtotal.amount)], [[[moving.variants.A, 2]], 50]);
      assert.equal((await guest.call('POST', '/store/orders', { ...body, expectedSubtotal: now.subtotal })).status, 201);
      assert.equal(Number((await ordersFor('price'))[0].items_subtotal), 50);
    });
    await check('prices sent by the browser are never used', async () => {
      const guest = new Browser(API);
      const forged = await guest.call('POST', '/store/cart/items', { variantId: A, quantity: 1, unitPrice: '0.01', price: { amount: '0.01', currency: 'USD' } });
      assert.equal(Number(forged.data.subtotal.amount), 10.1);
      const cheap = await guest.call('POST', '/store/orders', order('forged', { expectedSubtotal: { amount: '0.01', currency: 'USD' } }));
      assert.equal(cheap.status, 409);
      const wrongCurrency = await guest.call('POST', '/store/orders', order('forged', { expectedSubtotal: { amount: '10.10', currency: 'GHS' } }));
      assert.equal(wrongCurrency.status, 409);
      assert.equal((await guest.call('POST', '/store/orders', order('forged', { itemsSubtotal: '0.01', subtotal: '0.01' }))).status, 201);
      assert.equal(Number((await ordersFor('forged'))[0].items_subtotal), 10.1);
    });
    await check('insufficient stock refuses the order and keeps the basket', async () => {
      const scarce = await makeProduct({ A: 3 });
      const guest = new Browser(API);
      await add(guest, scarce.variants.A, 3);
      await setStock(scarce.variants.A, 1);
      const refused = await guest.call('POST', '/store/orders', order('short'));
      assert.deepEqual([refused.status, refused.json.error.details[0].reason, refused.json.error.details[0].available], [409, 'insufficient_stock', 1]);
      assert.deepEqual([lines(await basket(guest)), await stock(scarce.variants.A)], [[[scarce.variants.A, 3]], 1]);
    });
    await check('simultaneous repeats of one submission create one order and all return its reference', async () => {
      const guest = new Browser(API);
      const before = await stock(B);
      await add(guest, B, 2);
      const body = order('repeat');
      const results = await Promise.all(Array.from({ length: 5 }, () => guest.call('POST', '/store/orders', body)));
      assert.deepEqual(results.map((r) => r.status).sort(), [200, 200, 200, 200, 201], JSON.stringify(results.map((r) => r.json)));
      assert.equal(new Set(results.map((r) => r.data.reference)).size, 1);
      assert.deepEqual([(await ordersFor('repeat')).length, before - (await stock(B))], [1, 2]);
    });
    await check('two tabs submitting the same basket create one order', async () => {
      const guest = new Browser(API);
      await add(guest, B, 1);
      const results = await Promise.all([1, 2].map(() => guest.call('POST', '/store/orders', order('tabs'))));
      assert.deepEqual(results.map((r) => r.status).sort(), [201, 400]);
      assert.equal((await ordersFor('tabs')).length, 1);
    });
    await check('customers competing for the last units cannot oversell; the others keep their baskets', async () => {
      const last = await makeProduct({ A: 2 });
      const guests = Array.from({ length: 5 }, () => new Browser(API));
      for (const guest of guests) assert.equal((await add(guest, last.variants.A)).status, 201);
      const results = await Promise.all(guests.map((guest) => guest.call('POST', '/store/orders', order('last'))));
      assert.deepEqual(results.map((r) => r.status).sort(), [201, 201, 409, 409, 409]);
      assert.equal(await stock(last.variants.A), 0);
      for (const [i, guest] of guests.entries()) assert.equal((await basket(guest)).items.length, results[i].status === 201 ? 0 : 1);
    });
    await check('a quantity or price change racing the order never makes lines, total and stock disagree', async () => {
      const raced = await makeProduct({ A: 1000 });
      for (let i = 0; i < 12; i += 1) {
        const guest = new Browser(API);
        const id = (await add(guest, raced.variants.A, 1)).data.items[0].id;
        await Promise.all([
          guest.call('POST', '/store/orders', order('race')),
          guest.call('PATCH', `/store/cart/items/${id}`, { quantity: 7 }),
          setPrice(raced.id, i % 2 ? '10.10' : '33.33')
        ]);
      }
      const { rows } = await db.query(
        `SELECT o.items_subtotal = sum(i.line_total) AS agrees, sum(i.quantity)::int AS units
           FROM orders o JOIN order_items i ON i.order_id = o.id WHERE o.contact_email = $1 GROUP BY o.id`,
        [`race@${DOMAIN}`]
      );
      assert.equal(rows.length, 12);
      assert.ok(rows.every((row) => row.agrees));
      assert.equal(await stock(raced.variants.A), 1000 - rows.reduce((sum, row) => sum + row.units, 0));
    });
    await check('a failure part-way through leaves no order, keeps basket and stock, and the retry works', async () => {
      const guest = new Browser(API);
      const before = await stock(A);
      await add(guest, A, 2);
      const body = order('crash');
      // Fails the last step of createOrder, after the order, its items and the stock change were written.
      await db.query(`CREATE FUNCTION urj_basket_test_fail() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'simulated failure'; END $$ LANGUAGE plpgsql`);
      await db.query('CREATE TRIGGER urj_basket_test_fail BEFORE INSERT ON order_status_history FOR EACH ROW EXECUTE FUNCTION urj_basket_test_fail()');
      const failed = await guest.call('POST', '/store/orders', body);
      await dropFailure();
      assert.deepEqual([failed.status, failed.json.error.message], [500, 'An unexpected error occurred']);
      assert.deepEqual([(await ordersFor('crash')).length, await stock(A), lines(await basket(guest))], [0, before, [[A, 2]]]);
      assert.equal((await guest.call('POST', '/store/orders', body)).status, 201);
      assert.equal(await stock(A), before - 2);
    });
    await check('another site cannot change a basket or submit an order', async () => {
      const guest = new Browser(API);
      await add(guest, A);
      const foreign = { origin: 'https://elsewhere.invalid' };
      assert.equal((await guest.call('POST', '/store/cart/items', { variantId: A }, foreign)).status, 403);
      assert.equal((await guest.call('POST', '/store/orders', order('foreign'), foreign)).status, 403);
      assert.deepEqual(lines(await basket(guest)), [[A, 1]]);
    });

    console.log('Administration');
    await check('the order reaches admin with the right customer, items, notes, filters and report', async () => {
      const guest = new Browser(API);
      const before = await stock(B);
      const reportBefore = (await admin.call('GET', '/admin/store/reports/summary')).data.orders.total;
      await add(guest, other.variants.A, 2);
      await add(guest, B, 3, 'ensure');
      const placed = await guest.call('POST', '/store/orders', order('admin', {
        fulfilmentMethod: 'delivery',
        address: { line1: '1 Test Street', locality: 'Accra', countryCode: 'gh' },
        notes: 'Leave with reception'
      }));
      assert.equal(placed.status, 201);
      assert.match(placed.data.reference, /^URJ-[A-Z0-9]{8}$/);
      assert.deepEqual([placed.data.status, placed.data.paymentStatus], ['PENDING_REVIEW', 'NOT_REQUESTED']);
      assert.deepEqual((await basket(guest)).items, []);

      const detail = JSON.stringify((await admin.call('GET', `/admin/store/orders/${placed.data.reference}`)).data);
      for (const text of ['Buyer admin', `admin@${DOMAIN}`, '+44 20 5555 0142', '1 Test Street', 'Accra', 'GH', 'Leave with reception', main.sku('B'), other.sku('A'), main.name]) {
        assert.ok(detail.includes(text), `admin detail includes ${text}`);
      }
      const found = await admin.call('GET', `/admin/store/orders?q=${placed.data.reference}&stage=new`);
      assert.deepEqual(found.data.map((row: any) => row.reference), [placed.data.reference], JSON.stringify(found.json).slice(0, 300));
      assert.equal((await admin.call('GET', '/admin/store/reports/summary')).data.orders.total, reportBefore + 1);
      assert.equal(before - (await stock(B)), 3);

      // Later catalogue edits do not rewrite the order, and cancelling returns the stock.
      await db.query(`UPDATE products SET name = 'Renamed later', base_price = 99 WHERE id = $1`, [main.id]);
      const view = (await guest.call('GET', `/store/orders/${placed.data.reference}`)).data;
      assert.ok(view.items.some((item: any) => item.productName === main.name && Number(item.unitPrice.amount) === 10.1 && item.quantity === 3));
      assert.equal(Number(view.itemsSubtotal.amount), 38.4);
      assert.equal((await new Browser(API).call('GET', `/store/orders/${placed.data.reference}`)).status, 404);
      assert.equal((await admin.call('POST', `/admin/store/orders/${placed.data.reference}/status`, { status: 'CANCELLED' })).status, 200);
      assert.equal(await stock(B), before);
    });
    await check('a product cannot take the address of the basket or checkout page', async () => {
      for (const slug of ['basket', 'checkout']) {
        const res = await admin.call('PATCH', `/admin/store/products/${other.id}`, { slug });
        assert.equal(res.status, 400, JSON.stringify(res.json));
      }
    });
    console.log(`\n${passed()} checks passed.`);
  } catch (error) {
    console.error(server.log().slice(-1500));
    throw error;
  } finally {
    await server.stop();
    await cleanUp();
    await db.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
