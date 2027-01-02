/*
 * Production-mode checks against a dedicated *_test PostgreSQL database:
 * configuration refusal, hidden demonstration products, closed ordering, per-visitor rate limits.
 *
 *   TEST_DATABASE_URL=postgresql://…/uniquerosejay_test npm run test:production -w apps/server
 */
import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { runScript } from './support.js';

const TEST_DB = process.env.TEST_DATABASE_URL;
if (!TEST_DB) {
  console.error('Set TEST_DATABASE_URL to a dedicated *_test PostgreSQL database. Refusing to run.');
  process.exit(1);
}
const dbName = new URL(TEST_DB).pathname.replace(/^\/+/, '').toLowerCase();
if (!dbName.endsWith('_test')) {
  console.error('TEST_DATABASE_URL must target a *_test database, never the application database.');
  process.exit(1);
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const tsx = resolve(root, '../../node_modules/tsx/dist/cli.mjs');
const SITE = 'https://www.urj.invalid';
const production: NodeJS.ProcessEnv = {
  ...process.env,
  MEDIA_PROVIDER: 'local',
  DATABASE_URL: TEST_DB,
  NODE_ENV: 'production',
  CORS_ORIGINS: SITE,
  TRUST_PROXY: 'loopback',
  STORE_SHOW_DEMO_PRODUCTS: 'false',
  STORE_ORDERS_ENABLED: 'false'
};

const basePort = 5400 + Math.floor(Math.random() * 90);
const servers: ChildProcess[] = [];

async function start(offset: number, overrides: Record<string, string> = {}) {
  const port = basePort + offset;
  const child = spawn(process.execPath, [tsx, 'src/index.ts'], {
    cwd: root,
    env: { ...production, ...overrides, PORT: String(port) },
    stdio: 'pipe'
  });
  servers.push(child);
  let log = '';
  child.stdout?.on('data', (chunk) => { log += chunk; });
  child.stderr?.on('data', (chunk) => { log += chunk; });
  const api = `http://127.0.0.1:${port}/api`;
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try {
      const res = await fetch(`${api}/health`);
      await res.arrayBuffer();
      if (res.ok) return api;
    } catch {
      // not listening yet
    }
    await new Promise((done) => setTimeout(done, 150));
  }
  throw new Error(`Server did not start:\n${log}`);
}

async function call(api: string, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(api + path, {
    method,
    headers: { origin: SITE, ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    // rate-limit responses are plain text
  }
  return { status: res.status, json, text };
}

const enquiry = (label: string) => ({
  name: 'Production Check',
  email: `${label}@urj.invalid`,
  category: 'General inquiry',
  message: `Production-mode rate limit check ${label}.`
});

let passed = 0;
async function check(name: string, fn: () => Promise<void> | void) {
  await fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

async function main() {
  const db = new pg.Client({ connectionString: TEST_DB });
  await db.connect();
  const slug = `production-check-${randomBytes(4).toString('hex')}`;
  let productId = '';

  try {
    await check('production refuses missing, unsafe or misleading configuration', () => {
      const cases: [Record<string, string>, string][] = [
        [{ DATABASE_URL: '' }, 'DATABASE_URL'],
        [{ CORS_ORIGINS: '' }, 'CORS_ORIGINS'],
        [{ CORS_ORIGINS: 'http://www.urj.invalid' }, 'CORS_ORIGINS'],
        [{ CORS_ORIGINS: `${SITE}/` }, 'CORS_ORIGINS'],
        [{ CORS_ORIGINS: '*' }, 'CORS_ORIGINS'],
        [{ TRUST_PROXY: 'true' }, 'TRUST_PROXY'],
        [{ STORE_SHOW_DEMO_PRODUCTS: 'true' }, 'STORE_SHOW_DEMO_PRODUCTS'],
        [{ STORE_ORDERS_ENABLED: 'yes' }, 'STORE_ORDERS_ENABLED']
      ];
      for (const [overrides, variable] of cases) {
        // `--status` only reads, so even an unexpectedly accepted configuration changes nothing.
        const run = spawnSync(process.execPath, [tsx, 'src/db/migrate.ts', '--status'], {
          cwd: root,
          env: { ...production, ...overrides },
          encoding: 'utf8'
        });
        assert.equal(run.status, 1, `${JSON.stringify(Object.keys(overrides))} was accepted`);
        assert.match(run.stderr, new RegExp(variable));
        const password = new URL(TEST_DB!).password;
        if (password) assert.ok(!run.stderr.includes(password), 'configuration errors must not print secrets');
      }
    });

    await check('the demonstration seed refuses to run in production', () => {
      const run = spawnSync(process.execPath, [tsx, 'src/db/seed-demo.ts'], { cwd: root, env: production, encoding: 'utf8' });
      assert.equal(run.status, 1);
      assert.match(run.stderr, /Refusing to run/);
    });

    const demo = await db.query<{ slug: string; variant_id: string; stock: number }>(
      `SELECT p.slug, v.id AS variant_id, v.stock_quantity AS stock
         FROM products p JOIN product_variants v ON v.product_id = p.id AND v.is_active
        WHERE p.is_demo AND p.is_published AND p.archived_at IS NULL AND v.stock_quantity > 0 LIMIT 1`
    );
    assert.ok(demo.rows[0], 'the test database needs the demonstration seed');

    const created = await db.query<{ id: string }>(
      `INSERT INTO products (category_id, slug, name, short_description, description, currency, base_price, is_published, is_demo)
       SELECT id, $1, 'Production Check Product', 'Test record.', 'Test record.', 'USD', 10, true, false
         FROM product_categories WHERE slug = 'wigs' RETURNING id`,
      [slug]
    );
    productId = created.rows[0].id;
    const variant = await db.query<{ id: string }>(
      `INSERT INTO product_variants (product_id, sku, option_values, stock_quantity) VALUES ($1, $2, '{}', 5) RETURNING id`,
      [productId, `CHECK-${randomBytes(4).toString('hex').toUpperCase()}`]
    );
    const realVariant = variant.rows[0].id;

    const [closed, open, direct] = await Promise.all([
      start(0),
      start(1, { STORE_ORDERS_ENABLED: 'true' }),
      start(2, { TRUST_PROXY: '10.255.255.1' })
    ]);

    await check('readiness confirms the database and exposes nothing else', async () => {
      const ready = await call(closed, 'GET', '/health/ready');
      assert.equal(ready.status, 200);
      assert.deepEqual(ready.json, { status: 'ready' });
    });

    await check('the public catalogue lists genuine products only', async () => {
      const list = await call(closed, 'GET', '/store/products?pageSize=48');
      assert.equal(list.status, 200);
      assert.ok(list.json.data.every((product: { isDemo: boolean }) => !product.isDemo));
      assert.ok(list.json.data.some((product: { slug: string }) => product.slug === slug));
      assert.equal((await call(closed, 'GET', `/store/products/${demo.rows[0].slug}`)).status, 404);
      const detail = await call(closed, 'GET', `/store/products/${slug}`);
      assert.equal(detail.status, 200);
      assert.ok(detail.json.data.related.every((product: { isDemo: boolean }) => !product.isDemo));

      const real = await db.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM products WHERE is_published AND archived_at IS NULL AND NOT is_demo`
      );
      const groups = (await call(closed, 'GET', '/store/categories')).json.data as { categories: { productCount: number }[] }[];
      const counted = groups.flatMap((group) => group.categories).reduce((sum, category) => sum + category.productCount, 0);
      assert.equal(counted, real.rows[0].n);
    });

    await check('ordering is closed by default, for direct API calls too', async () => {
      const add = await call(closed, 'POST', '/store/cart/items', { variantId: realVariant, quantity: 1 });
      assert.equal(add.status, 403);
      assert.equal(add.json.error.code, 'ORDERING_CLOSED');
      const order = await call(closed, 'POST', '/store/orders', {
        idempotencyKey: randomUUID(),
        contact: { name: 'Check', email: 'check@urj.invalid', phone: '+000 000 000' },
        fulfilmentMethod: 'collection'
      });
      assert.equal(order.status, 403);
      assert.equal(order.json.error.code, 'ORDERING_CLOSED');
      assert.deepEqual((await call(closed, 'GET', '/store/fulfilment-methods')).json.data, []);
      assert.equal((await call(closed, 'GET', '/store/cart')).json.data.orderingEnabled, false);
    });

    await check('administration says when a published product is hidden as a demonstration, and can put it on sale', async () => {
      const email = `production-check-${Date.now()}@example.invalid`;
      const password = `Check-${randomBytes(12).toString('hex')}-9A`;
      // Not spawnSync: blocking here for over 5 seconds would leave a connection the server has closed in use.
      const run = await runScript({ ...production, ADMIN_PROVISION_PASSWORD: password }, 'src/admin/provision.ts', ['--email', email, '--name', 'Production Check', '--role', 'super_admin', '--confirm']);
      assert.equal(run.status, 0, run.stderr);
      try {
        const login = await fetch(`${closed}/admin/auth/login`, {
          method: 'POST',
          headers: { origin: SITE, 'content-type': 'application/json' },
          body: JSON.stringify({ email, password })
        });
        assert.equal(login.status, 200);
        const cookie = login.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
        const { id } = (await db.query<{ id: string }>('SELECT id FROM products WHERE slug = $1', [slug])).rows[0];
        const path = `/admin/store/products/${id}`;

        const hidden = await call(closed, 'PATCH', path, { isDemo: true }, { cookie });
        assert.equal(hidden.status, 200, JSON.stringify(hidden.json));
        assert.equal(hidden.json.data.isPublished, true);
        assert.equal(hidden.json.data.hiddenAsDemo, true);
        assert.equal((await call(closed, 'GET', `/store/products/${slug}`)).status, 404);

        const shown = await call(closed, 'PATCH', path, { isDemo: false }, { cookie });
        assert.equal(shown.json.data.hiddenAsDemo, false);
        assert.equal((await call(closed, 'GET', `/store/products/${slug}`)).status, 200);
        const newest = await call(closed, 'GET', '/store/products?sort=newest&pageSize=4');
        assert.equal(newest.json.data[0].slug, slug);
      } finally {
        await db.query('DELETE FROM admin_users WHERE email = $1', [email]);
      }
    });

    await check('with ordering open, demonstration products still cannot be added or reserve stock', async () => {
      assert.equal((await call(open, 'POST', '/store/cart/items', { variantId: demo.rows[0].variant_id, quantity: 1 })).status, 404);
      const add = await call(open, 'POST', '/store/cart/items', { variantId: realVariant, quantity: 1 });
      assert.equal(add.status, 201);
      assert.equal(add.json.data.orderingEnabled, true);
      const stock = await db.query<{ stock_quantity: number }>('SELECT stock_quantity FROM product_variants WHERE id = $1', [demo.rows[0].variant_id]);
      assert.equal(stock.rows[0].stock_quantity, demo.rows[0].stock);
    });

    await check('rate limits are per visitor behind a trusted proxy', async () => {
      for (let i = 0; i < 5; i += 1) {
        assert.equal((await call(closed, 'POST', '/store/enquiries', enquiry(`a${i}`), { 'x-forwarded-for': '203.0.113.10' })).status, 201);
      }
      assert.equal((await call(closed, 'POST', '/store/enquiries', enquiry('a5'), { 'x-forwarded-for': '203.0.113.10' })).status, 429);
      assert.equal((await call(closed, 'POST', '/store/enquiries', enquiry('b0'), { 'x-forwarded-for': '203.0.113.11' })).status, 201);
    });

    await check('an untrusted sender cannot avoid the limit by forging its address', async () => {
      let last = 0;
      for (let i = 0; i < 6; i += 1) {
        last = (await call(direct, 'POST', '/store/enquiries', enquiry(`c${i}`), { 'x-forwarded-for': `198.51.100.${i + 1}` })).status;
      }
      assert.equal(last, 429);
    });

    await check('other origins are refused and errors reveal no internals', async () => {
      const foreign = await call(closed, 'POST', '/store/enquiries', enquiry('d0'), { origin: 'https://other.invalid' });
      assert.equal(foreign.status, 403);
      const missing = await call(closed, 'GET', '/debug');
      assert.equal(missing.status, 404);
      assert.ok(!/node_modules|at .*\.ts/.test(missing.text));
      assert.equal((await call(closed, 'GET', '/admin/enquiries')).status, 401);
    });

    console.log(`Production mode: ${passed} checks passed`);
  } finally {
    for (const server of servers) server.kill();
    // Remove only what this run created.
    if (productId) {
      await db.query('DELETE FROM cart_items WHERE variant_id IN (SELECT id FROM product_variants WHERE product_id = $1)', [productId]);
      await db.query('DELETE FROM product_variants WHERE product_id = $1', [productId]);
      await db.query('DELETE FROM products WHERE id = $1', [productId]);
    }
    const sent = await db.query<{ reference: string }>(`DELETE FROM customer_enquiries WHERE name = 'Production Check' RETURNING reference`);
    await db.query('DELETE FROM notification_outbox WHERE event_reference = ANY($1)', [sent.rows.map((row) => row.reference)]);
    await db.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
