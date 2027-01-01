/*
 * Phase 3C Store Operations integration test — real HTTP against a disposable *_test PostgreSQL DB.
 *
 *   TEST_DATABASE_URL=postgresql://…/uniquerosejay_test npm run test:store-ops -w apps/server
 *
 * Tests product CRUD, archival, variant validation, duplicate SKUs, atomic/concurrent stock
 * adjustments, order status transitions & restock, audit logging, and RBAC enforcement.
 * Refuses to run against non-*_test or protected databases.
 */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const TEST_DB = process.env.TEST_DATABASE_URL;
if (!TEST_DB) {
  console.error('Set TEST_DATABASE_URL to a disposable database. Refusing to run.');
  process.exit(1);
}

const testDatabase = new URL(TEST_DB);
const testDatabaseName = testDatabase.pathname.replace(/^\/+/, '').toLowerCase();
const protectedDatabases = new Set(['postgres', 'template0', 'template1', 'uniquerosejay']);
if (!['postgres:', 'postgresql:'].includes(testDatabase.protocol) || !testDatabaseName.endsWith('_test') || protectedDatabases.has(testDatabaseName)) {
  console.error('TEST_DATABASE_URL must target a dedicated *_test PostgreSQL database. Refusing to run.');
  process.exit(1);
}

if (process.env.DATABASE_URL) {
  const appDatabase = new URL(process.env.DATABASE_URL);
  const same =
    appDatabase.hostname.toLowerCase() === testDatabase.hostname.toLowerCase() &&
    (appDatabase.port || '5432') === (testDatabase.port || '5432') &&
    appDatabase.pathname.replace(/^\/+/, '').toLowerCase() === testDatabaseName;
  if (same) {
    console.error('TEST_DATABASE_URL must not target the application database. Refusing to run.');
    process.exit(1);
  }
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = 4800 + Math.floor(Math.random() * 90);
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
const tsxCli = resolve(root, '../../node_modules/tsx/dist/cli.mjs');

function runScript(script: string, args: string[] = [], extraEnv: Record<string, string> = {}) {
  return spawnSync(process.execPath, [tsxCli, script, ...args], {
    cwd: root,
    env: { ...env, ...extraEnv },
    encoding: 'utf8'
  });
}

class Browser {
  cookies = new Map<string, string>();
  async call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(API + path, {
      method,
      headers: {
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(this.cookies.size ? { cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ') } : {}),
        ...headers
      },
      body: body ? JSON.stringify(body) : undefined
    });
    for (const line of res.headers.getSetCookie()) {
      const [pair] = line.split(';');
      const idx = pair.indexOf('=');
      const k = pair.slice(0, idx);
      const v = pair.slice(idx + 1);
      if (v === '') this.cookies.delete(k);
      else this.cookies.set(k, v);
    }
    const json = (await res.json()) as any;
    return { status: res.status, json, data: json.data };
  }
}

let passed = 0;
async function check(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    console.error(`  ✗ ${name}`);
    throw error;
  }
}

async function waitForServer(timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${API}/health`);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Test server did not start in time.');
}

async function main() {
  const mig = runScript('src/db/migrate.ts');
  if (mig.status !== 0) throw new Error(`Migration failed: ${mig.stderr || mig.stdout}`);
  const seed = runScript('src/db/seed-demo.ts');
  if (seed.status !== 0) throw new Error(`Demo seed failed: ${seed.stderr || seed.stdout}`);

  const db = new pg.Client({ connectionString: TEST_DB });
  await db.connect();

  // Clean previous Phase 3C test artefacts while keeping demo seed intact.
  await db.query('TRUNCATE stock_adjustments, admin_audit_logs, admin_sessions, admin_users RESTART IDENTITY CASCADE');
  await db.query(`DELETE FROM order_fulfilment_history WHERE order_id IN (SELECT id FROM orders WHERE contact_email LIKE '%@urj-ops.invalid')`);
  await db.query(`DELETE FROM order_status_history WHERE order_id IN (SELECT id FROM orders WHERE contact_email LIKE '%@urj-ops.invalid')`);
  await db.query(`DELETE FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE contact_email LIKE '%@urj-ops.invalid')`);
  await db.query(`DELETE FROM orders WHERE contact_email LIKE '%@urj-ops.invalid'`);
  await db.query(`DELETE FROM products WHERE slug LIKE 'ops-test-%'`);
  await db.query(`DELETE FROM product_categories WHERE slug LIKE 'ops-category-%'`);
  await db.query(`DELETE FROM product_categories WHERE slug LIKE 'ops-group-%'`);

  const superEmail = 'ops.super@urj-ops.invalid';
  const superPassword = `OpsSup3r-${randomBytes(8).toString('hex')}!`;
  const staffEmail = 'ops.reader@urj-ops.invalid';
  const staffPassword = `OpsRead4-${randomBytes(8).toString('hex')}!`;

  const prov = runScript(
    'src/admin/provision.ts',
    ['--email', superEmail, '--name', 'Ops Super', '--confirm'],
    { ADMIN_PROVISION_PASSWORD: superPassword }
  );
  assert.equal(prov.status, 0, prov.stderr || prov.stdout);

  let serverLog = '';
  const server = spawn(process.execPath, [tsxCli, 'src/index.ts'], {
    cwd: root,
    env,
    stdio: ['ignore', 'pipe', 'pipe']
  });
  server.stdout.on('data', (c) => (serverLog += c.toString()));
  server.stderr.on('data', (c) => (serverLog += c.toString()));

  try {
    await waitForServer();

    const anon = new Browser();
    const superAdmin = new Browser();
    const readOnlyAdmin = new Browser();
    const customer = new Browser();

    assert.equal((await superAdmin.call('POST', '/admin/auth/login', { email: superEmail, password: superPassword })).status, 200);
    const createdReader = await superAdmin.call('POST', '/admin/users', {
      email: staffEmail,
      fullName: 'Ops Reader',
      password: staffPassword,
      role: 'admin'
    });
    assert.equal(createdReader.status, 201);
    assert.equal((await readOnlyAdmin.call('POST', '/admin/auth/login', { email: staffEmail, password: staffPassword })).status, 200);

    console.log('Security & RBAC');
    await check('unauthenticated requests to store ops endpoints return 401', async () => {
      assert.equal((await anon.call('GET', '/admin/store/products')).status, 401);
      assert.equal((await anon.call('POST', '/admin/store/products', {})).status, 401);
      assert.equal((await anon.call('GET', '/admin/store/inventory')).status, 401);
      assert.equal((await anon.call('POST', '/admin/store/inventory/adjust', {})).status, 401);
      assert.equal((await anon.call('GET', '/admin/store/orders')).status, 401);
    });
    await check('read-only admin can read products, inventory, and orders but cannot mutate (403)', async () => {
      assert.equal((await readOnlyAdmin.call('GET', '/admin/store/products')).status, 200);
      assert.equal((await readOnlyAdmin.call('GET', '/admin/store/inventory')).status, 200);
      assert.equal((await readOnlyAdmin.call('GET', '/admin/store/orders')).status, 200);
      assert.equal((await readOnlyAdmin.call('GET', '/admin/store/categories/tree')).status, 200);
      assert.equal((await readOnlyAdmin.call('POST', '/admin/store/categories', {})).status, 403);
      assert.equal((await readOnlyAdmin.call('PATCH', `/admin/store/categories/${randomUUID()}`, { name: 'Blocked' })).status, 403);
      assert.equal((await readOnlyAdmin.call('PATCH', '/admin/store/categories/order', { categoryIds: [randomUUID()] })).status, 403);
      assert.equal((await readOnlyAdmin.call('POST', '/admin/store/products', { name: 'Blocked' })).status, 403);
      assert.equal((await readOnlyAdmin.call('POST', '/admin/store/inventory/adjust', { variantId: randomUUID(), mode: 'delta', value: 1, reason: 'restock' })).status, 403);
      assert.equal((await readOnlyAdmin.call('POST', '/admin/store/orders/URJ-AAAA2222/status', { status: 'CONFIRMED' })).status, 403);
    });

    console.log('Category management');
    let categoryGroupId = '';
    let categoryLeafId = '';
    const categorySuffix = randomBytes(4).toString('hex');
    const categoryGroupSlug = `ops-group-${categorySuffix}`;
    const categoryLeafSlug = `ops-category-${categorySuffix}`;
    await check('super_admin can create categories, reject duplicates, and edit hierarchy metadata', async () => {
      const created = await superAdmin.call('POST', '/admin/store/categories', {
        name: 'Ops Test Group',
        slug: categoryGroupSlug,
        description: 'Temporary integration-test group',
        presentationMode: 'general'
      });
      assert.equal(created.status, 201, JSON.stringify(created.json));
      categoryGroupId = created.data.id;
      assert.equal(created.data.parentId, null);

      const duplicate = await superAdmin.call('POST', '/admin/store/categories', {
        name: 'Another Ops Group',
        slug: categoryGroupSlug,
        presentationMode: 'general'
      });
      assert.equal(duplicate.status, 409);

      const child = await superAdmin.call('POST', '/admin/store/categories', {
        parentId: categoryGroupId,
        name: 'Ops Test Category',
        slug: categoryLeafSlug,
        description: 'Temporary integration-test category',
        presentationMode: 'fashion'
      });
      assert.equal(child.status, 201, JSON.stringify(child.json));
      categoryLeafId = child.data.id;

      const invalidParent = await superAdmin.call('POST', '/admin/store/categories', {
        parentId: categoryLeafId,
        name: 'Invalid Nested Category',
        slug: `ops-invalid-${categorySuffix}`,
        presentationMode: 'general'
      });
      assert.equal(invalidParent.status, 400);
      const inactiveGroup = await superAdmin.call('POST', '/admin/store/categories', {
        name: 'Ops Inactive Group',
        slug: `ops-group-inactive-${categorySuffix}`,
        isActive: false,
        presentationMode: 'general'
      });
      assert.equal(inactiveGroup.status, 201);
      assert.equal((await superAdmin.call('POST', '/admin/store/categories', {
        parentId: inactiveGroup.data.id,
        name: 'Invalid Active Child',
        slug: `ops-inactive-child-${categorySuffix}`,
        presentationMode: 'general'
      })).status, 400);

      const edited = await superAdmin.call('PATCH', `/admin/store/categories/${categoryLeafId}`, {
        name: 'Ops Test Category Edited',
        description: 'Edited category description'
      });
      assert.equal(edited.status, 200);
      assert.equal(edited.data.name, 'Ops Test Category Edited');
      assert.equal(edited.data.parentId, categoryGroupId);

      assert.equal((await superAdmin.call('PATCH', `/admin/store/categories/${categoryGroupId}`, { parentId: categoryGroupId })).status, 400);
      assert.equal((await superAdmin.call('PATCH', `/admin/store/categories/${categoryGroupId}`, { parentId: categoryLeafId })).status, 409);
    });
    await check('category order, reference protection, activation, and audit history work', async () => {
      const tree = await superAdmin.call('GET', '/admin/store/categories/tree');
      const groupIds = (tree.data as { id: string }[]).map((group) => group.id);
      assert.ok(groupIds.includes(categoryGroupId));
      const reordered = await superAdmin.call('PATCH', '/admin/store/categories/order', {
        categoryIds: [...groupIds].reverse()
      });
      assert.equal(reordered.status, 200);

      assert.equal((await superAdmin.call('PATCH', `/admin/store/categories/${categoryGroupId}`, { isActive: false })).status, 409);
      const product = await superAdmin.call('POST', '/admin/store/products', {
        categoryId: categoryLeafId,
        name: 'Ops Test Category Reference',
        slug: `ops-test-catref-${categorySuffix}`,
        currency: 'USD',
        basePrice: '1.00',
        isPublished: true,
        initialVariant: { sku: `OPS-CATREF-${categorySuffix.toUpperCase()}`, optionValues: {}, stockQuantity: 0 }
      });
      assert.equal(product.status, 201, JSON.stringify(product.json));
      assert.equal((await superAdmin.call('PATCH', `/admin/store/categories/${categoryLeafId}`, { isActive: false })).status, 409);
      assert.equal((await superAdmin.call('PATCH', `/admin/store/categories/${categoryLeafId}`, { parentId: null })).status, 409);

      assert.equal((await superAdmin.call('PATCH', `/admin/store/products/${product.data.id}`, { isPublished: false })).status, 200);
      const deactivated = await superAdmin.call('PATCH', `/admin/store/categories/${categoryLeafId}`, { isActive: false });
      assert.equal(deactivated.status, 200);
      assert.equal(deactivated.data.isActive, false);
      const activated = await superAdmin.call('PATCH', `/admin/store/categories/${categoryLeafId}`, { isActive: true });
      assert.equal(activated.status, 200);
      assert.equal(activated.data.isActive, true);

      const audit = await db.query<{ action: string }>(
        `SELECT action FROM admin_audit_logs WHERE entity_type = 'category' AND entity_id = ANY($1::text[])`,
        [['root', categoryGroupId, categoryLeafId]]
      );
      const actions = new Set(audit.rows.map((row) => row.action));
      for (const action of ['category.created', 'category.updated', 'category.reordered', 'category.deactivated', 'category.activated']) {
        assert.ok(actions.has(action), `Missing category audit action: ${action}`);
      }
    });

    console.log('Products, images & variants');
    const cats = await superAdmin.call('GET', '/admin/store/categories');
    assert.equal(cats.status, 200);
    const categoryId = cats.data.find((category: { slug: string }) => !category.slug.startsWith('ops-category-'))?.id as string | undefined;
    assert.ok(categoryId, 'a seeded category exists for product integration tests');

    let productId = '';
    const slug = `ops-test-${Date.now()}`;
    const sku1 = `OPS-SKU-${randomBytes(3).toString('hex').toUpperCase()}`;
    const sku2 = `OPS-SKU-${randomBytes(3).toString('hex').toUpperCase()}`;
    let variant1Id = '';

    await check('product validation rejects invalid slug, currency, and price', async () => {
      assert.equal(
        (await superAdmin.call('POST', '/admin/store/products', { categoryId, name: 'Bad', slug: 'BAD SLUG!', currency: 'USD', basePrice: '10.00' })).status,
        400
      );
      assert.equal(
        (await superAdmin.call('POST', '/admin/store/products', { categoryId, name: 'Bad', slug: `${slug}-c`, currency: 'us', basePrice: '10.00' })).status,
        400
      );
      assert.equal(
        (await superAdmin.call('POST', '/admin/store/products', { categoryId, name: 'Bad', slug: `${slug}-p`, currency: 'USD', basePrice: '-5.00' })).status,
        400
      );
    });
    await check('super_admin can create a draft product with initial variant and image', async () => {
      const res = await superAdmin.call('POST', '/admin/store/products', {
        categoryId,
        name: 'Ops Test Linen Shirt',
        slug,
        shortDescription: 'Phase 3C automated test product',
        description: 'Created during storeOps.integration.ts',
        currency: 'USD',
        basePrice: '140.00',
        isPublished: false,
        isDemo: true,
        specifications: [
          { label: 'Material', value: 'Cotton' },
          { label: 'Fit', value: 'Relaxed' }
        ],
        options: [
          { key: 'colour', label: 'Colour', display: 'swatch', values: [{ value: 'Ivory', hex: '#FFFFF0' }] },
          { key: 'size', label: 'Size', display: 'pill', values: [{ value: 'M' }, { value: 'L' }] }
        ],
        initialVariant: { sku: sku1, optionValues: { colour: 'Ivory', size: 'M' }, stockQuantity: 5 },
        initialImage: { src: '/images/urj/editorial-beauty-portrait.jpg', alt: 'Test shirt image' }
      });
      assert.equal(res.status, 201, JSON.stringify(res.json));
      productId = res.data.id;
      variant1Id = res.data.variants[0].id;
      assert.equal(res.data.isPublished, false);
      assert.equal(res.data.images.length, 1);
      assert.equal(res.data.specifications.length, 2);
      assert.deepEqual(res.data.options.map((option: { display: string }) => option.display), ['swatch', 'pill']);
      // Hidden from public Store while draft.
      assert.equal((await anon.call('GET', `/store/products/${slug}`)).status, 404);
    });
    await check('product updates, publish/unpublish reflect immediately on public Store', async () => {
      const upd = await superAdmin.call('PATCH', `/admin/store/products/${productId}`, {
        name: 'Ops Test Linen Shirt (Edited)',
        basePrice: '155.00',
        isPublished: true,
        specifications: [
          { label: 'Fabric', value: 'Washed linen' },
          { label: 'Fit', value: 'Relaxed' }
        ],
        options: [
          { key: 'colour', label: 'Colour', display: 'swatch', values: [{ value: 'Warm Ivory', hex: '#F6F0E4' }] },
          { key: 'size', label: 'Size', display: 'pill', values: [{ value: 'M' }, { value: 'L' }] }
        ],
        optionValueRenames: [{ key: 'colour', from: 'Ivory', to: 'Warm Ivory' }]
      });
      assert.equal(upd.status, 200);
      assert.equal(upd.data.isPublished, true);

      const pub = await anon.call('GET', `/store/products/${slug}`);
      assert.equal(pub.status, 200);
      assert.equal(pub.data.name, 'Ops Test Linen Shirt (Edited)');
      assert.equal(pub.data.priceFrom.amount, '155.0000');
      assert.deepEqual(pub.data.specifications, [
        { label: 'Fabric', value: 'Washed linen' },
        { label: 'Fit', value: 'Relaxed' }
      ]);
      assert.deepEqual(pub.data.options, [
        {
          key: 'colour',
          label: 'Colour',
          display: 'swatch',
          values: [{ value: 'Warm Ivory', hex: '#F6F0E4' }]
        },
        {
          key: 'size',
          label: 'Size',
          display: 'pill',
          values: [{ value: 'M' }, { value: 'L' }]
        }
      ]);
      assert.deepEqual(pub.data.variants[0].optionValues, {
        colour: 'Warm Ivory',
        size: 'M'
      });

      const invalidSpecs = await superAdmin.call('PATCH', `/admin/store/products/${productId}`, {
        specifications: [{ label: 'Fit', value: 'Relaxed' }, { label: 'fit', value: 'Slim' }]
      });
      assert.equal(invalidSpecs.status, 400);
      const invalidOptions = await superAdmin.call('PATCH', `/admin/store/products/${productId}`, {
        options: [{ key: 'size', label: 'Size', display: 'swatch', values: [{ value: '' }] }]
      });
      assert.equal(invalidOptions.status, 400);
      const removeAssignedValue = await superAdmin.call('PATCH', `/admin/store/products/${productId}`, {
        options: [
          { key: 'colour', label: 'Colour', display: 'swatch', values: [{ value: 'Obsidian', hex: '#222222' }] },
          { key: 'size', label: 'Size', display: 'pill', values: [{ value: 'M' }, { value: 'L' }] }
        ]
      });
      assert.equal(removeAssignedValue.status, 409);

      const unrelatedUpdate = await superAdmin.call('PATCH', `/admin/store/products/${productId}`, { shortDescription: 'Updated without losing attributes' });
      assert.equal(unrelatedUpdate.status, 200);
      assert.equal(unrelatedUpdate.data.specifications.length, 2);
      assert.equal(unrelatedUpdate.data.options[0].values[0].value, 'Warm Ivory');
    });
    await check('duplicate SKU rejected with 409; second variant created and updated', async () => {
      const dup = await superAdmin.call('POST', `/admin/store/products/${productId}/variants`, {
        sku: sku1,
        optionValues: { colour: 'Warm Ivory', size: 'L' },
        stockQuantity: 2
      });
      assert.equal(dup.status, 409);

      const v2 = await superAdmin.call('POST', `/admin/store/products/${productId}/variants`, {
        sku: sku2,
        optionValues: { colour: 'Warm Ivory', size: 'L' },
        priceOverride: '165.00',
        stockQuantity: 4
      });
      assert.equal(v2.status, 201);
      assert.equal(v2.data.effectivePrice, '165.0000');

      const v2Patch = await superAdmin.call('PATCH', `/admin/store/products/${productId}/variants/${v2.data.id}`, {
        priceOverride: '170.00'
      });
      assert.equal(v2Patch.status, 200);
      assert.equal(v2Patch.data.effectivePrice, '170.0000');
    });

    console.log('Inventory & concurrent stock updates');
    await check('negative stock adjustment rejected with 409', async () => {
      const res = await superAdmin.call('POST', '/admin/store/inventory/adjust', {
        variantId: variant1Id,
        mode: 'delta',
        value: -10,
        reason: 'damaged'
      });
      assert.equal(res.status, 409);
    });
    await check('set & delta adjustments persist and log history', async () => {
      const setRes = await superAdmin.call('POST', '/admin/store/inventory/adjust', {
        variantId: variant1Id,
        mode: 'set',
        value: 10,
        reason: 'manual_correction',
        note: 'Baseline stock count'
      });
      assert.equal(setRes.status, 201);
      assert.equal(setRes.data.newQuantity, 10);

      const hist = await superAdmin.call('GET', `/admin/store/inventory/adjustments?variantId=${variant1Id}`);
      assert.equal(hist.status, 200);
      assert.ok(hist.data.length >= 2);
      assert.equal(hist.data[0].reason, 'manual_correction');
    });
    await check('concurrent stock deltas serialize with zero lost updates', async () => {
      const results = await Promise.all(
        Array.from({ length: 6 }, () =>
          superAdmin.call('POST', '/admin/store/inventory/adjust', {
            variantId: variant1Id,
            mode: 'delta',
            value: 2,
            reason: 'restock'
          })
        )
      );
      assert.ok(results.every((r) => r.status === 201));
      const { rows } = await db.query<{ stock_quantity: number }>('SELECT stock_quantity FROM product_variants WHERE id = $1', [variant1Id]);
      assert.equal(rows[0].stock_quantity, 22); // 10 + 6*2
    });

    console.log('Orders & lifecycle transitions');
    // Place two real test orders through the public checkout API against our ops test product.
    const placeOrder = async () => {
      const b = new Browser();
      assert.equal((await b.call('POST', '/store/cart/items', { variantId: variant1Id, quantity: 2 })).status, 201);
      const ord = await b.call('POST', '/store/orders', {
        idempotencyKey: randomUUID(),
        contact: { name: 'Ops Order Customer', email: 'buyer@urj-ops.invalid', phone: '+44 20 5555 0100' },
        fulfilmentMethod: 'collection'
      });
      assert.equal(ord.status, 201, JSON.stringify(ord.json));
      return ord.data.reference as string;
    };
    const refFulfill = await placeOrder();
    const refCancel = await placeOrder();

    await check('order listing, search, and detail work', async () => {
      const list = await superAdmin.call('GET', `/admin/store/orders?q=${refFulfill}`);
      assert.equal(list.status, 200);
      assert.equal(list.data.length, 1);

      const det = await superAdmin.call('GET', `/admin/store/orders/${refFulfill}`);
      assert.equal(det.status, 200);
      assert.equal(det.data.status, 'PENDING_REVIEW');
      assert.deepEqual(det.data.allowedTransitions, ['CONFIRMED', 'CANCELLED']);
    });
    await check('fulfilment note rejects ordinary-admin mutation and validates input', async () => {
      assert.equal(
        (await readOnlyAdmin.call('PATCH', `/admin/store/orders/${refFulfill}/fulfilment`, { note: 'Internal packing detail' })).status,
        403
      );
      assert.equal(
        (await superAdmin.call('PATCH', `/admin/store/orders/${refFulfill}/fulfilment`, { note: 'x'.repeat(2001) })).status,
        400
      );
    });
    await check('fulfilment note update is attributed and exposed without changing order status', async () => {
      const saved = await superAdmin.call('PATCH', `/admin/store/orders/${refFulfill}/fulfilment`, {
        note: 'Prepare internal handover pack.'
      });
      assert.equal(saved.status, 200);
      assert.equal(saved.data.order.status, 'PENDING_REVIEW');
      assert.equal(saved.data.order.internalFulfilment.note, 'Prepare internal handover pack.');
      assert.equal(saved.data.order.fulfilmentHistory[0].activityType, 'INTERNAL_NOTE_UPDATED');
      assert.equal(saved.data.order.fulfilmentHistory[0].actorLabel, superEmail);

      const cleared = await superAdmin.call('PATCH', `/admin/store/orders/${refFulfill}/fulfilment`, { note: null });
      assert.equal(cleared.status, 200);
      assert.equal(cleared.data.order.internalFulfilment.note, null);
      assert.equal(cleared.data.order.status, 'PENDING_REVIEW');
    });
    await check('handover is recorded once, attributed, and does not change lifecycle status', async () => {
      const first = await superAdmin.call('POST', `/admin/store/orders/${refFulfill}/handover`, {
        note: 'Internal test handover record'
      });
      assert.equal(first.status, 201);
      assert.equal(first.data.order.status, 'PENDING_REVIEW');
      assert.equal(first.data.order.internalFulfilment.handoverStatus, 'RECORDED');
      assert.ok(first.data.order.internalFulfilment.handoverAt);
      assert.equal(first.data.order.internalFulfilment.handoverRecordedBy.label, superEmail);
      assert.equal(first.data.order.fulfilmentHistory[0].activityType, 'HANDOVER_RECORDED');
      assert.equal(first.data.order.fulfilmentHistory[0].actorLabel, superEmail);

      const audit = await db.query<{ action: string }>(
        `SELECT action FROM admin_audit_logs WHERE action = 'order.handover_recorded' ORDER BY created_at DESC LIMIT 1`
      );
      assert.equal(audit.rows[0]?.action, 'order.handover_recorded');

      const duplicate = await superAdmin.call('POST', `/admin/store/orders/${refFulfill}/handover`, {
        note: 'Duplicate attempt'
      });
      assert.equal(duplicate.status, 409);
    });
    await check('invalid skip transition (PENDING_REVIEW -> FULFILLED) rejected', async () => {
      const res = await superAdmin.call('POST', `/admin/store/orders/${refFulfill}/status`, { status: 'FULFILLED' });
      assert.equal(res.status, 400);
    });
    await check('valid lifecycle PENDING_REVIEW -> CONFIRMED -> FULFILLED; duplicate & post-terminal rejected', async () => {
      const c1 = await superAdmin.call('POST', `/admin/store/orders/${refFulfill}/status`, { status: 'CONFIRMED', note: 'Checked stock' });
      assert.equal(c1.status, 200);
      assert.equal(c1.data.order.status, 'CONFIRMED');
      // Duplicate transition
      assert.equal((await superAdmin.call('POST', `/admin/store/orders/${refFulfill}/status`, { status: 'CONFIRMED' })).status, 409);

      const f1 = await superAdmin.call('POST', `/admin/store/orders/${refFulfill}/status`, { status: 'FULFILLED' });
      assert.equal(f1.status, 200);
      assert.equal(f1.data.order.status, 'FULFILLED');
      assert.equal(f1.data.order.internalFulfilment.handoverStatus, 'RECORDED');
      assert.equal(f1.data.order.history.length, 3);
      assert.equal(f1.data.order.history[0].changedBy, superEmail);
      // Terminal cannot transition
      assert.equal((await superAdmin.call('POST', `/admin/store/orders/${refFulfill}/status`, { status: 'CANCELLED' })).status, 400);
    });
    await check('cancelling order with restockItems restores variant stock and writes adjustment history', async () => {
      const before = (await db.query<{ stock_quantity: number }>('SELECT stock_quantity FROM product_variants WHERE id = $1', [variant1Id])).rows[0].stock_quantity;
      const res = await superAdmin.call('POST', `/admin/store/orders/${refCancel}/status`, {
        status: 'CANCELLED',
        restockItems: true,
        note: 'Customer cancelled'
      });
      assert.equal(res.status, 200);
      assert.equal(res.data.order.status, 'CANCELLED');
      assert.equal(res.data.restocked.length, 1);
      const after = (await db.query<{ stock_quantity: number }>('SELECT stock_quantity FROM product_variants WHERE id = $1', [variant1Id])).rows[0].stock_quantity;
      assert.equal(after, before + 2);
      assert.equal((await superAdmin.call('POST', `/admin/store/orders/${refCancel}/status`, { status: 'CONFIRMED' })).status, 400);
    });

    console.log('Archival & audit log');
    await check('archiving product unpublishes it and blocks publishing until restored', async () => {
      const arch = await superAdmin.call('PATCH', `/admin/store/products/${productId}`, { archived: true });
      assert.equal(arch.status, 200);
      assert.equal(arch.data.isPublished, false);
      assert.ok(arch.data.archivedAt);
      assert.equal((await anon.call('GET', `/store/products/${slug}`)).status, 404);
      assert.equal((await superAdmin.call('PATCH', `/admin/store/products/${productId}`, { isPublished: true })).status, 400);

      const rest = await superAdmin.call('PATCH', `/admin/store/products/${productId}`, { archived: false });
      assert.equal(rest.status, 200);
      assert.equal(rest.data.archivedAt, null);
      assert.equal(rest.data.isPublished, false);
    });
    await check('audit logs capture all Phase 3C actions', async () => {
      const logs = await db.query<{ action: string }>('SELECT DISTINCT action FROM admin_audit_logs');
      const actions = new Set(logs.rows.map((r) => r.action));
      for (const expected of [
        'product.created',
        'product.published',
        'product.archived',
        'product.unarchived',
        'variant.created',
        'variant.updated',
        'inventory.adjusted',
        'order.status_changed'
      ]) {
        assert.ok(actions.has(expected), `Missing audit action: ${expected}`);
      }
    });

    // Leave customer browser reference unused-free
    assert.ok(customer);
  } finally {
    if (server.exitCode === null && server.signalCode === null) {
      await new Promise<void>((resolve) => {
        server.once('close', () => resolve());
        if (!server.kill()) resolve();
      });
    }
    await db.query(`DELETE FROM products WHERE slug LIKE 'ops-test-catref-%'`);
    await db.query(`DELETE FROM product_categories WHERE slug LIKE 'ops-category-%'`);
    await db.query(`DELETE FROM product_categories WHERE slug LIKE 'ops-group-%'`);
    await db.end();
    if (process.exitCode) console.error(serverLog.slice(-2000));
  }

  console.log(`\n${passed} store-ops checks passed.`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
