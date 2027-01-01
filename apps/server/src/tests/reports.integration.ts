/*
 * Dashboard figures, order and stock filters, reports and CSV exports (Phase 3E.7).
 *
 *   TEST_DATABASE_URL=postgresql://…/uniquerosejay_test npm run test:reports -w apps/server
 *
 * Writes only to the target *_test database and removes what it creates (admin tables are truncated).
 */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import { hashPassword } from '../admin/passwords.js';
import { toCsv } from '../lib/csv.js';
import { Browser, createChecks, requireTestDatabase, runScript, startServer } from './support.js';

const TEST_DB = requireTestDatabase();
const PORT = 5500 + Math.floor(Math.random() * 90);
const API = `http://127.0.0.1:${PORT}/api`;
const EMPTY_SCHEMA = 'urj_reports_empty';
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

/** Minimal RFC 4180 reader, written separately from the code under test. */
function parseCsv(text: string): Record<string, string>[] {
  assert.equal(text.charCodeAt(0), 0xfeff, 'the file starts with a byte-order mark');
  const rows: string[][] = [[]];
  let value = '';
  let quoted = false;
  const body = text.slice(1);
  for (let i = 0; i < body.length; i += 1) {
    const c = body[i];
    if (quoted) {
      if (c === '"' && body[i + 1] === '"') { value += '"'; i += 1; }
      else if (c === '"') quoted = false;
      else value += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1)!.push(value); value = ''; }
    else if (c === '\r') continue;
    else if (c === '\n') { rows.at(-1)!.push(value); value = ''; rows.push([]); }
    else value += c;
  }
  rows.pop();
  const [headers, ...data] = rows;
  for (const row of data) assert.equal(row.length, headers.length, 'every row has every column');
  return data.map((row) => Object.fromEntries(row.map((cell, i) => [headers[i], cell])));
}

async function main() {
  const migrated = await runScript(env, 'src/db/migrate.ts');
  assert.equal(migrated.status, 0, migrated.stderr || migrated.stdout);

  const db = new pg.Client({ connectionString: TEST_DB });
  await db.connect();
  const mine = `(SELECT id FROM orders WHERE contact_email LIKE '%@urj-reports.invalid')`;
  const cleanUp = async () => {
    await db.query('TRUNCATE admin_audit_logs, admin_sessions, admin_users RESTART IDENTITY CASCADE');
    await db.query(`DELETE FROM stock_adjustments WHERE order_id IN ${mine} OR product_id IN (SELECT id FROM products WHERE slug LIKE 'report-test-%')`);
    for (const table of ['order_fulfilment_history', 'order_status_history', 'order_items']) {
      await db.query(`DELETE FROM ${table} WHERE order_id IN ${mine}`);
    }
    await db.query(`DELETE FROM orders WHERE contact_email LIKE '%@urj-reports.invalid'`);
    await db.query(`DELETE FROM products WHERE slug LIKE 'report-test-%'`);
    await db.query(`DROP SCHEMA IF EXISTS ${EMPTY_SCHEMA} CASCADE`);
  };
  await cleanUp();

  const password = `Rep7-${randomBytes(9).toString('hex')}!Q`;
  const hash = await hashPassword(password);
  for (const [name, role] of [['super', 'super_admin'], ['reader', 'admin']]) {
    await db.query('INSERT INTO admin_users (email, full_name, password_hash, role) VALUES ($1, $2, $3, $4)', [`${name}@urj-reports.invalid`, `Report ${name}`, hash, role]);
  }
  const category = (await db.query(`SELECT id FROM product_categories WHERE slug = 'wigs'`)).rows[0]?.id as string;
  assert.ok(category, 'the test database needs its seeded categories');

  const server = await startServer(env, PORT);
  try {
    const superAdmin = new Browser(API);
    const reader = new Browser(API);
    const anon = new Browser(API);
    for (const [browser, name] of [[superAdmin, 'super'], [reader, 'reader']] as const) {
      assert.equal((await browser.call('POST', '/admin/auth/login', { email: `${name}@urj-reports.invalid`, password })).status, 200);
    }
    const exportCsv = async (browser: Browser, kind: string, search = '') => {
      const res = await fetch(`${API}/admin/store/exports/${kind}?${search}`, { headers: { cookie: browser.cookieHeader() } });
      // arrayBuffer, because text() drops the byte-order mark.
      const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(await res.arrayBuffer());
      return { status: res.status, headers: res.headers, text };
    };

    // ---- Fixtures, made through the real API wherever it supports them.
    const tag = randomBytes(4).toString('hex').toUpperCase();
    const slug = `report-test-${tag.toLowerCase()}`;
    const product = await superAdmin.call('POST', '/admin/store/products', {
      categoryId: category, name: `Report, "Quoted" ${tag}`, slug, currency: 'USD', basePrice: '10.00', isPublished: true,
      options: [{ key: 'size', label: 'Size', display: 'pill', values: ['A', 'B', 'C', 'D'].map((value) => ({ value })) }],
      initialVariant: { sku: `RPT-${tag}-A`, optionValues: { size: 'A' }, stockQuantity: 100 }
    });
    assert.equal(product.status, 201, JSON.stringify(product.json));
    const productId = product.data.id as string;
    const addVariant = async (size: string, stockQuantity: number, isActive = true) => {
      const res = await superAdmin.call('POST', `/admin/store/products/${productId}/variants`, { sku: `RPT-${tag}-${size}`, optionValues: { size }, stockQuantity, isActive });
      assert.equal(res.status, 201, JSON.stringify(res.json));
    };
    await addVariant('B', 3);
    await addVariant('C', 0);
    await addVariant('D', 0, false);
    const variantA = (await db.query('SELECT id FROM product_variants WHERE sku = $1', [`RPT-${tag}-A`])).rows[0].id as string;
    const stockA = async () => (await db.query('SELECT stock_quantity FROM product_variants WHERE id = $1', [variantA])).rows[0].stock_quantity as number;

    const place = async (key: string, name = `Buyer ${key}`) => {
      const customer = new Browser(API);
      assert.equal((await customer.call('POST', '/store/cart/items', { variantId: variantA, quantity: 2 })).status, 201);
      const res = await customer.call('POST', '/store/orders', {
        idempotencyKey: randomUUID(),
        contact: { name, email: `${key}-${tag.toLowerCase()}@urj-reports.invalid`, phone: '+44 20 5555 0142' },
        fulfilmentMethod: 'collection'
      });
      assert.equal(res.status, 201, JSON.stringify(res.json));
      return res.data.reference as string;
    };
    const move = async (reference: string, status: string) => {
      const res = await superAdmin.call('POST', `/admin/store/orders/${reference}/status`, { status });
      assert.equal(res.status, 200, JSON.stringify(res.json));
    };
    // No API sets a payment status (no payments exist), so the recorded value is set directly.
    const pay = (reference: string, status: string) => db.query('UPDATE orders SET payment_status = $2 WHERE reference = $1', [reference, status]);

    const formula = '=HYPERLINK("http://x.invalid","Zoë")';
    const refs = { new: await place('new', formula), preparing: '', handedOver: '', fulfilled: '', cancelled: '', oldA: '', oldB: '' };
    refs.preparing = await place('preparing');
    await move(refs.preparing, 'CONFIRMED');
    await pay(refs.preparing, 'AWAITING_PAYMENT');
    refs.handedOver = await place('handed');
    await move(refs.handedOver, 'CONFIRMED');
    await pay(refs.handedOver, 'PAID');
    assert.equal((await superAdmin.call('POST', `/admin/store/orders/${refs.handedOver}/handover`, { note: 'private handover note' })).status, 201);
    refs.fulfilled = await place('fulfilled');
    await move(refs.fulfilled, 'CONFIRMED');
    await move(refs.fulfilled, 'FULFILLED');
    await pay(refs.fulfilled, 'PAID');
    refs.cancelled = await place('cancelled');
    await pay(refs.cancelled, 'AWAITING_PAYMENT');
    const beforeCancel = await stockA();
    await move(refs.cancelled, 'CANCELLED');
    const afterCancel = await stockA();
    refs.oldA = await place('olda');
    refs.oldB = await place('oldb');
    await db.query(`UPDATE orders SET created_at = '2001-06-15T23:59:59Z' WHERE reference = $1`, [refs.oldA]);
    await db.query(`UPDATE orders SET created_at = '2001-06-16T00:00:00Z' WHERE reference = $1`, [refs.oldB]);

    console.log('Dashboard');
    const overview = (await superAdmin.call('GET', '/admin/overview')).data;
    await check('order counts equal an independent recount of the orders table', async () => {
      const { rows } = await db.query('SELECT status, payment_status, handover_status FROM orders');
      const count = (test: (o: any) => boolean) => rows.filter(test).length;
      const { demoOrders: _demo, ...counts } = overview.store.orders;
      assert.deepEqual(counts, {
        total: rows.length,
        new: count((o) => o.status === 'PENDING_REVIEW'),
        awaitingPayment: count((o) => o.payment_status === 'AWAITING_PAYMENT' && o.status !== 'CANCELLED'),
        paidToProcess: count((o) => o.payment_status === 'PAID' && ['PENDING_REVIEW', 'CONFIRMED'].includes(o.status)),
        preparing: count((o) => o.status === 'CONFIRMED' && o.handover_status !== 'RECORDED'),
        handedOver: count((o) => o.status === 'CONFIRMED' && o.handover_status === 'RECORDED'),
        fulfilled: count((o) => o.status === 'FULFILLED'),
        cancelled: count((o) => o.status === 'CANCELLED')
      });
      assert.equal(counts.new + counts.preparing + counts.handedOver + counts.fulfilled + counts.cancelled, counts.total);
    });
    await check('stock counts equal an independent recount of active variants on unarchived products', async () => {
      const { rows } = await db.query<{ product_id: string; stock_quantity: number }>(
        'SELECT p.id AS product_id, v.stock_quantity FROM products p LEFT JOIN product_variants v ON v.product_id = p.id AND v.is_active WHERE p.archived_at IS NULL'
      );
      const variants = rows.filter((r) => r.stock_quantity !== null).map((r) => r.stock_quantity);
      const totals = new Map<string, number>();
      for (const r of rows) totals.set(r.product_id, (totals.get(r.product_id) ?? 0) + (r.stock_quantity ?? 0));
      const low = (n: number) => n >= 1 && n <= 3;
      assert.equal(overview.store.variants.total, variants.length);
      assert.equal(overview.store.variants.lowStock, variants.filter(low).length);
      assert.equal(overview.store.variants.outOfStock, variants.filter((n) => n === 0).length);
      assert.equal(overview.store.productStock.lowStock, [...totals.values()].filter(low).length);
      assert.equal(overview.store.productStock.outOfStock, [...totals.values()].filter((n) => n === 0).length);
    });
    await check('every dashboard figure matches the list it links to', async () => {
      const { orders, variants, productStock } = overview.store;
      const links: [string, number][] = [
        ['orders?stage=new', orders.new],
        ['orders?stage=awaiting_payment', orders.awaitingPayment],
        ['orders?stage=paid_to_process', orders.paidToProcess],
        ['orders?stage=preparing', orders.preparing],
        ['orders?stage=handed_over', orders.handedOver],
        ['orders?stage=fulfilled', orders.fulfilled],
        ['orders?stage=cancelled', orders.cancelled],
        ['orders?', orders.total],
        ['inventory?stockStatus=low_stock&variantStatus=active', variants.lowStock],
        ['inventory?stockStatus=out_of_stock&variantStatus=active', variants.outOfStock],
        ['products?stockStatus=low_stock', productStock.lowStock],
        ['products?stockStatus=out_of_stock', productStock.outOfStock]
      ];
      for (const [path, expected] of links) {
        const res = await superAdmin.call('GET', `/admin/store/${path}`);
        assert.equal(res.json.meta.total, expected, path);
      }
    });
    await check('recent activity shows real events, without private notes or restricted audit data', async () => {
      const { data } = await reader.call('GET', '/admin/overview');
      assert.equal(data.auditAccess, false);
      assert.deepEqual(data.recentAudit, []);
      assert.ok(data.recentActivity.length > 0 && data.recentActivity.length <= 10);
      const times = data.recentActivity.map((a: any) => a.createdAt);
      assert.deepEqual(times, [...times].sort().reverse());
      const restock = data.recentActivity.find((a: any) => a.type === 'stock' && a.orderReference === refs.cancelled);
      assert.equal(restock.delta, 2);
      assert.doesNotMatch(JSON.stringify(data), /private handover note|ipAddress/);
    });

    console.log('Orders and stock');
    const find = async (search: string, browser = superAdmin) => {
      const res = await browser.call('GET', `/admin/store/orders?pageSize=50&${search}`);
      assert.equal(res.status, 200, JSON.stringify(res.json));
      return res.data as any[];
    };
    const references = (rows: any[]) => rows.map((r) => r.reference).sort();
    await check('orders are found by customer, phone, SKU and product, and filters combine', async () => {
      const all = Object.values(refs).sort();
      assert.deepEqual(references(await find(`q=RPT-${tag}-A`)), all);
      assert.deepEqual(references(await find(`q=${encodeURIComponent(`"Quoted" ${tag}`)}`)), all);
      assert.ok(references(await find(`q=${encodeURIComponent('5555 0142')}`)).includes(refs.new));
      assert.deepEqual(references(await find(`q=handed-${tag.toLowerCase()}`)), [refs.handedOver]);
      assert.deepEqual(references(await find(`q=RPT-${tag}-A&payment=PAID`)), [refs.handedOver, refs.fulfilled].sort());
      assert.deepEqual(references(await find(`q=RPT-${tag}-A&stage=paid_to_process`)), [refs.handedOver]);
      assert.deepEqual(references(await find(`q=RPT-${tag}-A&stage=awaiting_payment`)), [refs.preparing]);
      assert.deepEqual(references(await find(`q=RPT-${tag}-A&status=CONFIRMED`)), [refs.preparing, refs.handedOver].sort());
      assert.deepEqual(await find(`q=RPT-${tag}-NOPE`), []);
    });
    await check('date ranges include both whole days in UTC', async () => {
      assert.deepEqual(references(await find('from=2001-06-15&to=2001-06-15')), [refs.oldA]);
      assert.deepEqual(references(await find('from=2001-06-16&to=2001-06-16')), [refs.oldB]);
      assert.deepEqual(references(await find('from=2001-06-15&to=2001-06-16')), [refs.oldA, refs.oldB].sort());
    });
    await check('invalid filters are rejected', async () => {
      for (const search of ['stage=shipped', 'payment=STOLEN', 'from=yesterday', 'from=2001-06-16&to=2001-06-15']) {
        assert.equal((await superAdmin.call('GET', `/admin/store/orders?${search}`)).status, 400, search);
      }
    });
    await check('order rows carry the details needed without opening the order', async () => {
      const [row] = await find(`q=${refs.handedOver}`);
      assert.equal(row.stage, 'handed_over');
      assert.equal(row.itemsSummary, `2 x Report, "Quoted" ${tag} (RPT-${tag}-A)`);
      assert.ok(row.handoverAt);
    });
    await check('stock levels: 3 is low, 0 is out, inactive variants are left out of warnings', async () => {
      const skus = async (search: string) => (await superAdmin.call('GET', `/admin/store/inventory?q=${slug}&${search}`)).data.map((v: any) => v.sku.slice(-1)).sort();
      assert.deepEqual(await skus('stockStatus=low_stock'), ['B']);
      assert.deepEqual(await skus('stockStatus=out_of_stock'), ['C', 'D']);
      assert.deepEqual(await skus('stockStatus=out_of_stock&variantStatus=active'), ['C']);
      assert.deepEqual(await skus('stockStatus=in_stock'), ['A']);
    });
    await check('cancelling still returns reserved stock once', async () => {
      assert.equal(afterCancel, beforeCancel + 2);
      assert.equal((await superAdmin.call('POST', `/admin/store/orders/${refs.cancelled}/status`, { status: 'CANCELLED' })).status, 409);
      assert.equal(await stockA(), 100 - 6 * 2);
    });

    console.log('Reports');
    await check('a dated report totals only that period and never reports revenue', async () => {
      const { status, data } = await reader.call('GET', '/admin/store/reports/summary?from=2001-06-15&to=2001-06-16');
      assert.equal(status, 200);
      assert.deepEqual(data.orders.byStage, { new: 2, preparing: 0, handed_over: 0, fulfilled: 0, cancelled: 0 });
      assert.equal(data.orders.total, 2);
      assert.equal(data.orders.requestedValues.length, 1);
      assert.equal(Number(data.orders.requestedValues[0].amount), 40);
      assert.equal(data.orders.verifiedRevenue, null);
      assert.deepEqual(data.topProducts.map((p: any) => [p.productId, p.units, p.orders]), [[productId, 4, 2]]);
      assert.deepEqual(data.stockMovements, []);
      assert.doesNotMatch(JSON.stringify(data), /urj-reports\.invalid|Buyer/);
    });
    await check('cancelled orders are kept out of the requested value', async () => {
      const sum = async (sql: string) => Number((await db.query(`SELECT coalesce(sum(items_subtotal), 0) AS total FROM orders WHERE ${sql}`)).rows[0].total);
      const { data } = await superAdmin.call('GET', '/admin/store/reports/summary');
      const total = (key: string) => data.orders.requestedValues.reduce((acc: number, v: any) => acc + Number(v[key]), 0);
      assert.equal(total('amount').toFixed(4), (await sum(`status <> 'CANCELLED'`)).toFixed(4));
      assert.equal(total('cancelledAmount').toFixed(4), (await sum(`status = 'CANCELLED'`)).toFixed(4));
      assert.equal(data.orders.total, overview.store.orders.total);
    });
    await check('a period without records gives zeros, not an error', async () => {
      const { data } = await reader.call('GET', '/admin/store/reports/summary?from=1999-01-01&to=1999-01-02');
      assert.equal(data.orders.total, 0);
      assert.deepEqual([data.orders.requestedValues, data.topProducts, data.stockMovements], [[], [], []]);
    });

    console.log('CSV exports');
    await check('text is quoted, and formulas are made harmless', () => {
      assert.equal(toCsv(['a', 'b'], [['x,y', 'say "hi"']]), '\uFEFFa,b\r\n"x,y","say ""hi"""\r\n');
      for (const start of ['=1+1', '+1', '-1', '@SUM(A1)', '\t=1']) assert.ok(parseCsv(toCsv(['v'], [[start]]))[0].v.startsWith("'"), start);
      assert.deepEqual(parseCsv(toCsv(['v'], [[-5]])), [{ v: '-5' }]);
    });
    await check('an order export matches the filtered list and is a private download', async () => {
      const file = await exportCsv(superAdmin, 'orders', `q=RPT-${tag}-A&includeCustomer=true`);
      assert.equal(file.status, 200, file.text);
      assert.match(file.headers.get('content-type')!, /^text\/csv; charset=utf-8/);
      assert.match(file.headers.get('content-disposition')!, /^attachment; filename="urj-orders-\d{4}-\d\d-\d\d\.csv"$/);
      assert.match(file.headers.get('cache-control')!, /no-store/);
      const rows = parseCsv(file.text);
      assert.deepEqual(rows.map((r) => r.Reference).sort(), Object.values(refs).sort());
      const row = rows.find((r) => r.Reference === refs.new)!;
      assert.equal(row['Customer name'], `'${formula}`);
      assert.equal(row['Customer phone'], "'+44 20 5555 0142");
      assert.equal(row.Items, `2 x Report, "Quoted" ${tag} (RPT-${tag}-A)`);
      assert.equal(Number(row['Items subtotal (requested)']), 20);
      assert.equal(row['Delivery charge'], '', 'an undecided charge stays blank, not zero');
    });
    await check('an export holds every matching row, not one page', async () => {
      const total = (await superAdmin.call('GET', '/admin/store/inventory')).json.meta.total;
      assert.equal(parseCsv((await exportCsv(superAdmin, 'inventory')).text).length, total);
      const products = parseCsv((await exportCsv(superAdmin, 'products', `q=${slug}`)).text);
      assert.equal(products.length, 1);
      assert.equal(products[0].Units, String(await stockA() + 3));
    });
    await check('customer details never reach an ordinary admin export, and only a super admin can ask for them', async () => {
      const file = await exportCsv(reader, 'orders', `q=RPT-${tag}-A`);
      assert.equal(file.status, 200);
      assert.equal(parseCsv(file.text).length, 7);
      assert.doesNotMatch(file.text, /Customer|urj-reports\.invalid|5555|Buyer|HYPERLINK/);
      assert.equal((await exportCsv(reader, 'orders', 'includeCustomer=true')).status, 403);
    });
    await check('signed-out visitors get nothing', async () => {
      for (const kind of ['orders', 'inventory', 'products']) assert.equal((await exportCsv(anon, kind)).status, 401);
      assert.equal((await anon.call('GET', '/admin/store/reports/summary')).status, 401);
    });
    await check('each export is audited without the search text, and a refused one is not', async () => {
      const { rows } = await db.query(`SELECT actor_label, entity_id, metadata FROM admin_audit_logs WHERE action = 'report.exported' ORDER BY id`);
      assert.deepEqual(rows.map((r) => [r.actor_label.split('@')[0], r.entity_id]), [['super', 'orders'], ['super', 'inventory'], ['super', 'products'], ['reader', 'orders']]);
      assert.equal(rows[0].metadata.filters.includeCustomer, 'true');
      assert.equal(rows[0].metadata.filters.searched, true);
      assert.equal(rows[0].metadata.rows, 7);
      assert.doesNotMatch(JSON.stringify(rows), new RegExp(`RPT-${tag}`));
      assert.equal((await reader.call('GET', '/admin/audit-logs')).status, 403);
    });
    await check('an ordinary admin stays read-only', async () => {
      assert.equal((await reader.call('POST', `/admin/store/orders/${refs.new}/status`, { status: 'CONFIRMED' })).status, 403);
      assert.equal((await reader.call('POST', '/admin/store/inventory/adjust', { variantId: variantA, mode: 'delta', value: 1, reason: 'restock' })).status, 403);
    });
    await check('repeated exports are limited for each administrator', async () => {
      let status = 200;
      for (let i = 0; i < 31 && status === 200; i += 1) status = (await exportCsv(reader, 'products', `q=${slug}`)).status;
      assert.equal(status, 429);
      assert.equal((await exportCsv(superAdmin, 'products', `q=${slug}`)).status, 200);
    });

    console.log('Empty store, and a database without migration 0005');
    await db.query(`CREATE SCHEMA ${EMPTY_SCHEMA}`);
    for (const table of ['orders', 'order_items', 'order_status_history', 'stock_adjustments', 'products', 'product_variants', 'product_images', 'product_categories', 'fulfilment_methods', 'carts', 'cart_items', 'admin_audit_logs']) {
      await db.query(`CREATE TABLE ${EMPTY_SCHEMA}.${table} (LIKE public.${table} INCLUDING DEFAULTS INCLUDING INDEXES)`);
    }
    await db.query(`ALTER TABLE ${EMPTY_SCHEMA}.orders DROP COLUMN handover_status, DROP COLUMN handover_at`);
    const emptyUrl = new URL(TEST_DB);
    emptyUrl.searchParams.set('options', `-c search_path=${EMPTY_SCHEMA}`);
    process.env.DATABASE_URL = emptyUrl.toString();
    const { pool } = await import('../db/client.js');
    try {
      await check('every figure is zero and every list is empty', async () => {
        const { getAdminOverview } = await import('../admin/service.js');
        const { getStoreReport } = await import('../admin/reports.js');
        const { listAdminOrders } = await import('../admin/storeOps.js');
        const { adminOrderListQuery } = await import('../admin/storeOpsSchemas.js');
        const actor = { id: randomUUID(), email: 'x@urj-reports.invalid', role: 'super_admin' } as Parameters<typeof getAdminOverview>[0];
        const empty = await getAdminOverview(actor);
        assert.ok(Object.values(empty.store.orders).every((n) => n === 0), JSON.stringify(empty.store.orders));
        assert.ok(Object.values(empty.store.variants).every((n) => n === 0), JSON.stringify(empty.store.variants));
        assert.deepEqual([empty.stockAlerts, empty.recentActivity, empty.recentOrders], [[], [], []]);
        assert.equal((await getStoreReport({})).orders.total, 0);
        assert.equal((await listAdminOrders(adminOrderListQuery.parse({ stage: 'handed_over' }))).meta.total, 0);
      });
    } finally {
      await pool.end();
    }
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
