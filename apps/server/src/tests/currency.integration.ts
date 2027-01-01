/*
 * ISO 4217 currency validation at the API and in the database (Phase 3E).
 *
 *   TEST_DATABASE_URL=postgresql://…/uniquerosejay_test npm run test:currency -w apps/server
 *
 * Writes only to the target *_test database and removes what it creates (admin tables are truncated).
 */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { hashPassword } from '../admin/passwords.js';
import { currencySchema, ISO_CURRENCY_CODES } from '../lib/currency.js';
import { Browser, createChecks, requireTestDatabase, runScript, startServer } from './support.js';

const TEST_DB = requireTestDatabase();
const PORT = 5300 + Math.floor(Math.random() * 90);
const API = `http://127.0.0.1:${PORT}/api`;
const env: NodeJS.ProcessEnv = {
  ...process.env,
  MEDIA_PROVIDER: 'local',
  DATABASE_URL: TEST_DB,
  PORT: String(PORT),
  NODE_ENV: 'test',
  CORS_ORIGINS: 'http://localhost:3010',
  STORE_SHOW_DEMO_PRODUCTS: 'true',
  STORE_ORDERS_ENABLED: 'true'
};
const { check, passed } = createChecks();
const pgCode = (code: string) => (error: { code?: string }) => error.code === code;

async function main() {
  const migrated = await runScript(env, 'src/db/migrate.ts');
  assert.equal(migrated.status, 0, migrated.stderr || migrated.stdout);

  const db = new pg.Client({ connectionString: TEST_DB });
  await db.connect();
  const cleanUp = async () => {
    await db.query('TRUNCATE admin_audit_logs, admin_sessions, admin_users RESTART IDENTITY CASCADE');
    await db.query(`DELETE FROM products WHERE slug LIKE 'currency-test-%'`);
  };
  await cleanUp();

  /** Everything the suite did not create itself, to prove existing records are left alone. */
  const fingerprint = async () =>
    (
      await db.query(
        `SELECT (SELECT md5(coalesce(string_agg(p::text, '|' ORDER BY id), '')) FROM products p WHERE slug NOT LIKE 'currency-test-%') AS products,
                (SELECT md5(coalesce(string_agg(o::text, '|' ORDER BY id), '')) FROM orders o) AS orders,
                (SELECT md5(coalesce(string_agg(i::text, '|' ORDER BY id), '')) FROM order_items i) AS items`
      )
    ).rows[0];
  const before = await fingerprint();

  const email = 'currency.super@urj-currency.invalid';
  const password = `Cur7-${randomBytes(9).toString('hex')}!Q`;
  await db.query(`INSERT INTO admin_users (email, full_name, password_hash, role) VALUES ($1, 'Currency Test', $2, 'super_admin')`, [
    email,
    await hashPassword(password)
  ]);
  const { rows: methods } = await db.query<{ code: string; is_enabled: boolean }>('SELECT code, is_enabled FROM fulfilment_methods');
  const category = (await db.query(`SELECT id FROM product_categories WHERE slug = 'wigs'`)).rows[0]?.id as string | undefined;
  assert.ok(category, 'the test database needs its seeded categories');

  const server = await startServer(env, PORT);
  try {
    console.log('Currency list and normalization');
    await check('accepts GHS and USD; trims and upper-cases', () => {
      for (const [input, expected] of [['GHS', 'GHS'], ['USD', 'USD'], ['ghs', 'GHS'], ['  uSd ', 'USD']]) {
        assert.equal(currencySchema.parse(input), expected);
      }
    });
    await check('rejects withdrawn, unknown, non-spendable, malformed and missing values with a clear message', () => {
      const cases: [unknown, RegExp][] = [
        ['GHC', /Use GHS/],
        ['ghc', /Use GHS/],
        ['ZZZ', /ZZZ is not a current ISO 4217/],
        ['HRK', /not a current/],
        ['XXX', /not a current/],
        ['XTS', /not a current/],
        ['XAU', /not a current/],
        ['US', /3-letter/],
        ['USDD', /3-letter/],
        ['U$D', /3-letter/],
        ['', /Enter a currency code/],
        ['   ', /Enter a currency code/],
        [undefined, /Enter a currency code/],
        [null, /Enter a currency code/],
        [840, /Enter a currency code/]
      ];
      for (const [input, message] of cases) {
        const result = currencySchema.safeParse(input);
        assert.equal(result.success, false, `${String(input)} was accepted`);
        assert.match(result.error!.issues[0].message, message);
      }
    });
    await check('the database table holds exactly the same codes as the API', async () => {
      const { rows } = await db.query<{ code: string }>('SELECT code FROM currencies ORDER BY code');
      assert.deepEqual(rows.map((row) => row.code), [...ISO_CURRENCY_CODES].sort());
    });

    console.log('Admin API');
    const admin = new Browser(API);
    assert.equal((await admin.call('POST', '/admin/auth/login', { email, password })).status, 200);
    const slug = () => `currency-test-${randomBytes(5).toString('hex')}`;
    const create = (currency: unknown, extra: Record<string, unknown> = {}) =>
      admin.call('POST', '/admin/store/products', { categoryId: category, name: 'Currency Test', slug: slug(), currency, basePrice: '10.00', ...extra });
    const stored = async (id: string) => (await db.query('SELECT currency FROM products WHERE id = $1', [id])).rows[0].currency as string;

    let productId = '';
    await check('creating a product stores the normalized code', async () => {
      for (const [input, expected] of [['ghs', 'GHS'], [' usd ', 'USD']]) {
        const res = await create(input);
        assert.equal(res.status, 201, JSON.stringify(res.json));
        assert.equal(res.data.currency, expected);
        assert.equal(res.data.currencyIsValid, true);
        assert.equal(await stored(res.data.id), expected);
        productId = res.data.id;
      }
    });
    await check('creating a product with an invalid or missing currency returns 400 on that field', async () => {
      const count = async () => (await db.query('SELECT count(*)::int AS n FROM products')).rows[0].n;
      const existing = await count();
      for (const currency of ['GHC', 'ZZZ', 'US', '', null, undefined]) {
        const res = await create(currency);
        assert.equal(res.status, 400, `${String(currency)} was accepted`);
        assert.equal(res.json.error.details[0].path, 'currency');
      }
      assert.equal(await count(), existing);
    });
    await check('updating a product validates and normalizes the currency', async () => {
      const bad = await admin.call('PATCH', `/admin/store/products/${productId}`, { currency: 'GHC' });
      assert.equal(bad.status, 400);
      assert.match(JSON.stringify(bad.json), /Use GHS/);
      assert.equal(await stored(productId), 'USD');
      assert.equal((await admin.call('PATCH', `/admin/store/products/${productId}`, { currency: 'ghs' })).data.currency, 'GHS');
    });

    console.log('Database');
    await check('the database itself refuses an invalid code on products, orders and order items', async () => {
      await assert.rejects(db.query(`UPDATE products SET currency = 'GHC' WHERE id = $1`, [productId]), pgCode('23503'));
      const { rows } = await db.query<{ table: string }>(
        `SELECT conrelid::regclass::text AS table FROM pg_constraint
          WHERE contype = 'f' AND confrelid = 'currencies'::regclass ORDER BY 1`
      );
      assert.deepEqual(rows.map((row) => row.table), ['order_items', 'orders', 'payments', 'products', 'site_settings']);
    });
    await check('migration 0007 leaves existing invalid rows exactly as they were', async () => {
      const sql = await readFile(new URL('../../migrations/0007_iso_currencies.sql', import.meta.url), 'utf8');
      // A scratch schema stands in for a database that already holds GHC. Each step commits on its own, as it
      // would for real: PostgreSQL re-checks rows that were inserted in the same transaction.
      const tables = ['products', 'orders', 'order_items'];
      await db.query('CREATE SCHEMA currency_migration_check');
      try {
        await db.query('SET search_path TO currency_migration_check');
        for (const table of tables) {
          await db.query(`CREATE TABLE ${table} (id int PRIMARY KEY, currency char(3) NOT NULL, note text)`);
          await db.query(`INSERT INTO ${table} VALUES (1, 'GHC', 'legacy'), (2, 'USD', 'fine')`);
        }
        await db.query(sql);
        for (const table of tables) {
          const { rows } = await db.query(`SELECT * FROM ${table} ORDER BY id`);
          assert.deepEqual(rows, [{ id: 1, currency: 'GHC', note: 'legacy' }, { id: 2, currency: 'USD', note: 'fine' }]);
          await db.query(`UPDATE ${table} SET note = 'edited', currency = 'GHC' WHERE id = 1`);
          await assert.rejects(db.query(`INSERT INTO ${table} VALUES (3, 'GHC')`), pgCode('23503'));
          await assert.rejects(db.query(`UPDATE ${table} SET currency = 'GHC' WHERE id = 2`), pgCode('23503'));
          await db.query(`UPDATE ${table} SET currency = 'GHS' WHERE id = 1`);
        }
      } finally {
        await db.query('RESET search_path');
        await db.query('DROP SCHEMA currency_migration_check CASCADE');
      }
    });

    console.log('A product saved before validation existed');
    let legacyId = '';
    let variantId = '';
    await check('stays readable and editable without its currency being rewritten', async () => {
      const created = await create('USD', { initialVariant: { sku: `CUR-${randomBytes(4).toString('hex').toUpperCase()}`, stockQuantity: 5 } });
      assert.equal(created.status, 201, JSON.stringify(created.json));
      legacyId = created.data.id;
      variantId = created.data.variants[0].id;
      // Bypass the constraint once to recreate the state of an older database.
      await db.query(`SET session_replication_role = replica`);
      await db.query(`UPDATE products SET currency = 'GHC' WHERE id = $1`, [legacyId]);
      await db.query(`SET session_replication_role = DEFAULT`);

      const read = await admin.call('GET', `/admin/store/products/${legacyId}`);
      assert.equal(read.data.currency, 'GHC');
      assert.equal(read.data.currencyIsValid, false);
      const edited = await admin.call('PATCH', `/admin/store/products/${legacyId}`, { name: 'Currency Test Edited' });
      assert.equal(edited.status, 200, JSON.stringify(edited.json));
      assert.equal(await stored(legacyId), 'GHC');
    });
    await check('cannot be published until the currency is corrected', async () => {
      const refused = await admin.call('PATCH', `/admin/store/products/${legacyId}`, { isPublished: true });
      assert.equal(refused.status, 400);
      assert.match(refused.json.error.message, /GHC is not a current ISO 4217/);
    });
    await check('cannot be ordered if it was already published', async () => {
      await db.query('UPDATE products SET is_published = true WHERE id = $1', [legacyId]);
      await db.query(`UPDATE fulfilment_methods SET is_enabled = true WHERE code = 'collection'`);
      const shopper = new Browser(API);
      const added = await shopper.call('POST', '/store/cart/items', { variantId, quantity: 1 });
      assert.equal(added.status, 201, JSON.stringify(added.json));
      const order = await shopper.call('POST', '/store/orders', {
        idempotencyKey: randomUUID(),
        contact: { name: 'Currency Customer', email: 'buyer@urj-currency.invalid', phone: '+44 20 5555 0199' },
        fulfilmentMethod: 'collection'
      });
      assert.equal(order.status, 409, JSON.stringify(order.json));
      assert.match(order.json.error.message, /cannot be ordered online/);
      const { rows } = await db.query('SELECT stock_quantity FROM product_variants WHERE id = $1', [variantId]);
      assert.equal(rows[0].stock_quantity, 5, 'no stock was reserved');
      await db.query('UPDATE products SET is_published = false WHERE id = $1', [legacyId]);
    });
    await check('can be corrected and then published', async () => {
      const fixed = await admin.call('PATCH', `/admin/store/products/${legacyId}`, { currency: 'GHS', isPublished: true });
      assert.equal(fixed.status, 200, JSON.stringify(fixed.json));
      assert.equal(await stored(legacyId), 'GHS');
    });
    await check('existing products, orders and order items are unchanged', async () => {
      assert.deepEqual(await fingerprint(), before);
    });
  } finally {
    await server.stop();
    for (const method of methods) {
      await db.query('UPDATE fulfilment_methods SET is_enabled = $2 WHERE code = $1', [method.code, method.is_enabled]);
    }
    await db.query(
      `DELETE FROM carts WHERE id IN (SELECT ci.cart_id FROM cart_items ci JOIN product_variants v ON v.id = ci.variant_id
         JOIN products p ON p.id = v.product_id WHERE p.slug LIKE 'currency-test-%')`
    );
    await cleanUp();
    await db.end();
    if (process.exitCode) console.error(server.log().slice(-2000));
  }
  console.log(`\n${passed()} currency checks passed.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1); // an open database connection must not keep a failed run alive
});
