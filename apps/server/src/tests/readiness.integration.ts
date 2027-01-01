/*
 * Corrections from the Phase 3E.8 audit, over real HTTP against a real PostgreSQL database.
 *
 *   TEST_DATABASE_URL=postgresql://…/uniquerosejay_test npm run test:readiness -w apps/server
 *
 * Writes only to the target *_test database and removes what it creates (admin tables are truncated).
 */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import { hashPassword } from '../admin/passwords.js';
import { Browser, createChecks, requireTestDatabase, runScript, startServer } from './support.js';

const TEST_DB = requireTestDatabase();
const PORT = 5700 + Math.floor(Math.random() * 90);
const API = `http://127.0.0.1:${PORT}/api`;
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
  const db = new pg.Client({ connectionString: TEST_DB });
  await db.connect();
  const cleanUp = async () => {
    const orders = `(SELECT id FROM orders WHERE contact_email = 'buyer@urj-readiness.invalid')`;
    await db.query(`DELETE FROM stock_adjustments WHERE order_id IN ${orders}`);
    for (const table of ['order_status_history', 'order_items']) await db.query(`DELETE FROM ${table} WHERE order_id IN ${orders}`);
    await db.query(`DELETE FROM orders WHERE contact_email = 'buyer@urj-readiness.invalid'`);
    await db.query('TRUNCATE admin_audit_logs, admin_sessions, admin_users RESTART IDENTITY CASCADE');
    await db.query(`DELETE FROM stock_adjustments WHERE product_id IN (SELECT id FROM products WHERE slug LIKE 'readiness-%')`);
    await db.query(`DELETE FROM products WHERE slug LIKE 'readiness-%'`);
    await db.query(`DELETE FROM carts WHERE token_hash LIKE 'readiness-%'`);
  };
  await cleanUp();
  const password = `Rdy8-${randomBytes(9).toString('hex')}!Q`;
  const adminId = (await db.query(
    `INSERT INTO admin_users (email, full_name, password_hash, role) VALUES ('super@urj-readiness.invalid', 'Readiness super', $1, 'super_admin') RETURNING id`,
    [await hashPassword(password)]
  )).rows[0].id as string;
  const category = (await db.query(`SELECT id FROM product_categories WHERE slug = 'wigs'`)).rows[0]?.id as string;
  assert.ok(category, 'the test database needs its seeded categories');

  const server = await startServer(env, PORT);
  try {
    const admin = new Browser(API);
    assert.equal((await admin.call('POST', '/admin/auth/login', { email: 'super@urj-readiness.invalid', password })).status, 200);
    const guest = new Browser(API);
    const slug = `readiness-${randomBytes(3).toString('hex')}`;
    const product = {
      categoryId: category, name: 'Readiness item', currency: 'USD', basePrice: '10.00',
      options: [{ key: 'size', label: 'Size', display: 'pill', values: [{ value: 'A' }, { value: 'B' }] }]
    };
    const variant = (tag: string) => ({ sku: `RDY-${slug.slice(-6).toUpperCase()}-${tag}`, optionValues: { size: tag }, stockQuantity: 2 });
    let id = '';
    let first = '';
    const publish = (isPublished: boolean) => admin.call('PATCH', `/admin/store/products/${id}`, { isPublished });
    const setActive = (variantId: string, isActive: boolean) => admin.call('PATCH', `/admin/store/products/${id}/variants/${variantId}`, { isActive });
    const publicStatus = async () => (await guest.call('GET', `/store/products/${slug}`)).status;

    console.log('Publishing');
    await check('a product without an active variant cannot be published', async () => {
      const refused = await admin.call('POST', '/admin/store/products', { ...product, slug, isPublished: true });
      assert.equal(refused.status, 400, JSON.stringify(refused.json));
      assert.match(refused.json.error.message, /active variant/);
      const draft = await admin.call('POST', '/admin/store/products', { ...product, slug });
      assert.equal(draft.status, 201, JSON.stringify(draft.json));
      id = draft.data.id;
      assert.equal((await publish(true)).status, 400);
      first = (await admin.call('POST', `/admin/store/products/${id}/variants`, variant('A'))).data.id;
      assert.equal((await setActive(first, false)).status, 200, 'a draft may have no active variant');
      assert.equal((await publish(true)).status, 400);
      assert.equal((await setActive(first, true)).status, 200);
      assert.equal((await publish(true)).status, 200);
      assert.equal(await publicStatus(), 200);
    });
    await check('the last active variant of a published product cannot be switched off', async () => {
      const refused = await setActive(first, false);
      assert.equal(refused.status, 409, JSON.stringify(refused.json));
      const second = (await admin.call('POST', `/admin/store/products/${id}/variants`, variant('B'))).data.id as string;
      const race = await Promise.all([setActive(first, false), setActive(second, false)]);
      assert.deepEqual(race.map((res) => res.status).sort(), [200, 409], 'simultaneous changes leave one active');
      assert.equal(await publicStatus(), 200);
      const left = race[0].status === 409 ? first : second;
      assert.equal((await publish(false)).status, 200);
      assert.equal((await setActive(left, false)).status, 200);
    });
    await check('a product already published without an active variant can still be edited and unpublished', async () => {
      await db.query('UPDATE products SET is_published = true WHERE id = $1', [id]);
      assert.equal((await admin.call('PATCH', `/admin/store/products/${id}`, { name: 'Readiness item 2', isPublished: true })).status, 200);
      assert.equal((await publish(false)).status, 200);
    });

    console.log('Deleting products');
    const exists = async (table: string, productId: string) =>
      Number((await db.query(`SELECT count(*) FROM ${table} WHERE ${table === 'products' ? 'id' : 'product_id'} = $1`, [productId])).rows[0].count);
    const createOnSale = async (tag: string) => {
      const res = await admin.call('POST', '/admin/store/products', {
        ...product, slug: `${slug}-${tag}`, isPublished: true, initialVariant: { ...variant('A'), sku: `RDY-${slug.slice(-6).toUpperCase()}-${tag.toUpperCase()}` }
      });
      assert.equal(res.status, 201, JSON.stringify(res.json));
      return { id: res.data.id as string, variantId: res.data.variants[0].id as string };
    };
    const remove = (browser: Browser, productId: string) => browser.call('DELETE', `/admin/store/products/${productId}`);
    const placeOrder = (browser: Browser) =>
      browser.call('POST', '/store/orders', {
        idempotencyKey: randomUUID(), contact: { name: 'Buyer', email: 'buyer@urj-readiness.invalid', phone: '+44 20 5555 0142' }, fulfilmentMethod: 'collection'
      });
    await check('only administrators who manage the Store can delete a product', async () => {
      const item = await createOnSale('perm');
      assert.equal((await remove(guest, item.id)).status, 401);
      await db.query(
        `INSERT INTO admin_users (email, full_name, password_hash, role) VALUES ('staff@urj-readiness.invalid', 'Readiness staff', $1, 'admin')`,
        [await hashPassword(password)]
      );
      const staff = new Browser(API);
      assert.equal((await staff.call('POST', '/admin/auth/login', { email: 'staff@urj-readiness.invalid', password })).status, 200);
      assert.equal((await remove(staff, item.id)).status, 403);
      assert.equal(await exists('products', item.id), 1);
      assert.equal((await remove(admin, 'not-an-id')).status, 400);
      assert.equal((await remove(admin, randomUUID())).status, 404);
    });
    await check('deleting a never-ordered product removes its records and basket lines, and is audited', async () => {
      const item = await createOnSale('gone');
      await db.query(`INSERT INTO product_images (product_id, src, alt, width, height) VALUES ($1, '/images/readiness.jpg', 'Test', 10, 10)`, [item.id]);
      assert.equal(await exists('stock_adjustments', item.id), 1, 'opening stock is in the history');
      const shopper = new Browser(API);
      assert.equal((await shopper.call('POST', '/store/cart/items', { variantId: item.variantId, quantity: 1 })).status, 201);
      const res = await remove(admin, item.id);
      assert.equal(res.status, 200, JSON.stringify(res.json));
      for (const table of ['products', 'product_variants', 'product_images', 'stock_adjustments']) assert.equal(await exists(table, item.id), 0, table);
      assert.equal((await shopper.call('GET', '/store/cart')).data.itemCount, 0);
      assert.equal((await guest.call('GET', `/store/products/${slug}-gone`)).status, 404);
      const log = (await db.query(`SELECT metadata FROM admin_audit_logs WHERE action = 'product.deleted' AND entity_id = $1`, [item.id])).rows;
      assert.equal(log.length, 1);
      assert.equal(log[0].metadata.slug, `${slug}-gone`);
      assert.equal(log[0].metadata.variants[0].stockQuantity, 2);
      assert.equal((await remove(admin, item.id)).status, 404, 'a repeat finds nothing');
    });
    await check('a product on a past order cannot be deleted, and nothing about it changes', async () => {
      const item = await createOnSale('sold');
      const shopper = new Browser(API);
      assert.equal((await shopper.call('POST', '/store/cart/items', { variantId: item.variantId, quantity: 1 })).status, 201);
      const order = await placeOrder(shopper);
      assert.equal(order.status, 201, JSON.stringify(order.json));
      const refused = await remove(admin, item.id);
      assert.equal(refused.status, 409, JSON.stringify(refused.json));
      assert.match(refused.json.error.message, /Archive it/);
      assert.equal(await exists('products', item.id), 1);
      assert.equal(await exists('stock_adjustments', item.id), 1);
      assert.equal((await admin.call('PATCH', `/admin/store/products/${item.id}`, { archived: true })).status, 200);
      assert.match((await remove(admin, item.id)).json.error.message, /It is archived/);
      assert.equal((await admin.call('GET', `/admin/store/orders/${order.data.reference}`)).data.items.length, 1);
    });
    await check('deleting while a customer orders leaves either the order or the deletion, never both', async () => {
      for (let i = 0; i < 6; i += 1) {
        const item = await createOnSale(`race${i}`);
        const shopper = new Browser(API);
        assert.equal((await shopper.call('POST', '/store/cart/items', { variantId: item.variantId, quantity: 1 })).status, 201);
        const [order, deletion] = await Promise.all([placeOrder(shopper), remove(admin, item.id)]);
        assert.ok(order.status < 500 && deletion.status < 500, `order ${order.status}, deletion ${deletion.status}`);
        assert.equal(order.status === 201, deletion.status === 409, `order ${order.status}, deletion ${deletion.status}`);
        assert.equal(await exists('products', item.id), order.status === 201 ? 1 : 0);
        assert.equal(await exists('order_items', item.id), order.status === 201 ? 1 : 0);
      }
    });

    console.log('Input');
    await check('NUL characters are refused with 400 everywhere', async () => {
      for (const path of ['/store/products?q=%00', '/admin/store/products?q=a%00', '/admin/store/orders?q=%00', '/admin/store/inventory?q=%00', '/admin/enquiries?q=%00', '/admin/audit-logs?q=%00']) {
        assert.equal((await admin.call('GET', path)).status, 400, path);
      }
      const enquiry = { name: 'A\0B', email: 'nul@urj-readiness.invalid', category: 'Store', message: 'A message with enough text.' };
      assert.equal((await guest.call('POST', '/store/enquiries', enquiry)).status, 400);
      const nested = { ...product, slug: `${slug}-nul`, specifications: [{ label: 'Size', value: 'a\0' }] };
      assert.equal((await admin.call('POST', '/admin/store/products', nested)).status, 400);
    });
    await check('invalid checkout attempts do not use up the order limit, and real ones still do', async () => {
      const shopper = new Browser(API);
      const order = { idempotencyKey: randomUUID(), contact: { name: 'Buyer', email: 'buyer@urj-readiness.invalid', phone: '+44 20 5555 0142' }, fulfilmentMethod: 'collection' };
      for (let i = 0; i < 12; i += 1) assert.equal((await shopper.call('POST', '/store/orders', {})).status, 400);
      for (let i = 0; i < 10; i += 1) assert.notEqual((await shopper.call('POST', '/store/orders', order)).status, 429, `attempt ${i + 1}`);
      const limited = await fetch(`${API}/store/orders`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': (shopper as unknown as { address: string }).address },
        body: JSON.stringify(order)
      });
      assert.equal(limited.status, 429);
    });

    console.log('Clean-up');
    await check('the clean-up command removes only long-expired baskets and sessions, and only with --apply', async () => {
      for (const [tag, age] of [['old', '8 days'], ['recent', '1 day'], ['live', '-1 day']]) {
        await db.query(`INSERT INTO carts (token_hash, expires_at) VALUES ($1, now() - $2::interval)`, [`readiness-${tag}`, age]);
        await db.query(`INSERT INTO admin_sessions (admin_id, token_hash, expires_at) VALUES ($1, $2, now() - $3::interval)`, [adminId, `readiness-${tag}`, age]);
      }
      const left = async (table: string) =>
        (await db.query(`SELECT token_hash FROM ${table} WHERE token_hash LIKE 'readiness-%' ORDER BY 1`)).rows.map((row) => row.token_hash.slice(10));
      const dry = await runScript(env, 'src/db/cleanup.ts');
      assert.equal(dry.status, 0, dry.stderr);
      assert.match(dry.stdout, /Dry run only/);
      assert.deepEqual(await left('carts'), ['live', 'old', 'recent']);
      const applied = await runScript(env, 'src/db/cleanup.ts', ['--apply']);
      assert.equal(applied.status, 0, applied.stderr);
      assert.deepEqual(await left('carts'), ['live', 'recent']);
      assert.deepEqual(await left('admin_sessions'), ['live', 'recent']);
      assert.equal((await admin.call('GET', '/admin/auth/me')).status, 200, 'the signed-in administrator stays signed in');
    });
    console.log(`\n${passed()} readiness checks passed.`);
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
