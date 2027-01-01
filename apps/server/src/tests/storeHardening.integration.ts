/*
 * Phase 3D Store hardening integration test — real HTTP against a disposable *_test PostgreSQL DB.
 *
 *   TEST_DATABASE_URL=postgresql://…/uniquerosejay_test npm run test:hardening -w apps/server
 *
 * Covers product image upload/validation/replacement/ordering/deletion and storage failure, orphan
 * cleanup, idempotent and concurrent inventory adjustments, stock-history filtering, exactly-once
 * cancellation restock (including concurrent cancellations and the database-level guard), audit-log
 * filtering/pagination/redaction, RBAC, resource-level authorization and cross-site protection.
 * Refuses to run against non-*_test or protected databases. Uses its own temporary media directory.
 */
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import pg from 'pg';
import { FAKE_CLOUD, startFakeCloudinary } from './fakeCloudinary.js';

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
  const app = new URL(process.env.DATABASE_URL);
  if (
    app.hostname.toLowerCase() === testDatabase.hostname.toLowerCase() &&
    (app.port || '5432') === (testDatabase.port || '5432') &&
    app.pathname.replace(/^\/+/, '').toLowerCase() === testDatabaseName
  ) {
    console.error('TEST_DATABASE_URL must not target the application database. Refusing to run.');
    process.exit(1);
  }
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const tsxCli = resolve(root, '../../node_modules/tsx/dist/cli.mjs');
const ORIGIN = 'http://localhost:3010';
const mediaDir = mkdtempSync(join(tmpdir(), 'urj-media-'));
const brokenMediaPath = join(mediaDir, 'not-a-directory');
writeFileSync(brokenMediaPath, 'this file blocks directory creation');

const baseEnv: NodeJS.ProcessEnv = { ...process.env, MEDIA_PROVIDER: 'local', DATABASE_URL: TEST_DB, NODE_ENV: 'test', CORS_ORIGINS: ORIGIN, MEDIA_STORAGE_DIR: mediaDir, STORE_SHOW_DEMO_PRODUCTS: 'true', STORE_ORDERS_ENABLED: 'true' };

/**
 * Runs a script without blocking this process. A blocked event loop would miss the API closing idle
 * keep-alive connections, and the next request would then fail with ECONNRESET.
 */
function runScript(script: string, args: string[] = [], extraEnv: Record<string, string> = {}) {
  return new Promise<{ status: number | null; stdout: string; stderr: string }>((done, fail) => {
    const child = spawn(process.execPath, [tsxCli, script, ...args], { cwd: root, env: { ...baseEnv, ...extraEnv }, stdio: 'pipe' });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', fail);
    child.on('close', (status) => done({ status, stdout, stderr }));
  });
}

// ---- Image fixtures ----------------------------------------------------------------------------
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Buffer) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
/** A real, decodable RGB PNG of the given size. */
function makePng(width: number, height: number) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.alloc((width * 3 + 1) * height, 0x80);
  for (let y = 0; y < height; y++) raw[y * (width * 3 + 1)] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}
/** Minimal JPEG header with a baseline SOF0 frame (enough for signature + dimension checks). */
function makeJpeg(width: number, height: number) {
  const sof = Buffer.from([0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 0xff, width >> 8, width & 0xff, 0x03, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof, Buffer.from([0xff, 0xd9])]);
}

// ---- HTTP client -------------------------------------------------------------------------------
class Browser {
  cookies = new Map<string, string>();
  constructor(private api: string) {}
  private cookieHeader(): Record<string, string> {
    return this.cookies.size ? { cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ') } : {};
  }
  private absorb(res: Response) {
    for (const line of res.headers.getSetCookie()) {
      const [pair] = line.split(';');
      const idx = pair.indexOf('=');
      const k = pair.slice(0, idx);
      const v = pair.slice(idx + 1);
      if (v === '') this.cookies.delete(k);
      else this.cookies.set(k, v);
    }
  }
  async call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(this.api + path, {
      method,
      headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), origin: ORIGIN, ...this.cookieHeader(), ...headers },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    this.absorb(res);
    const json = (await res.json().catch(() => ({}))) as any;
    return { status: res.status, json, data: json.data, headers: res.headers };
  }
  async upload(method: 'POST' | 'PUT', path: string, bytes: Buffer, contentType: string, headers: Record<string, string> = {}) {
    const res = await fetch(this.api + path, {
      method,
      headers: { 'content-type': contentType, origin: ORIGIN, ...this.cookieHeader(), ...headers },
      body: new Uint8Array(bytes)
    });
    this.absorb(res);
    const json = (await res.json().catch(() => ({}))) as any;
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
    process.exitCode = 1;
    throw error;
  }
}

function startServer(port: number, extraEnv: Record<string, string> = {}) {
  let log = '';
  const child = spawn(process.execPath, [tsxCli, 'src/index.ts'], {
    cwd: root,
    env: { ...baseEnv, PORT: String(port), ...extraEnv },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  child.stdout?.on('data', (c) => (log += c.toString()));
  child.stderr?.on('data', (c) => (log += c.toString()));
  return { child, log: () => log };
}
async function waitFor(api: string, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      if ((await fetch(`${api}/health`)).ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Server ${api} did not start in time.`);
}
async function stop(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  await new Promise<void>((resolveStop) => {
    child.once('close', () => resolveStop());
    if (!child.kill()) resolveStop();
  });
}

async function main() {
  const mig = await runScript('src/db/migrate.ts');
  if (mig.status !== 0) throw new Error(`Migration failed: ${mig.stderr || mig.stdout}`);
  const seed = await runScript('src/db/seed-demo.ts');
  if (seed.status !== 0) throw new Error(`Demo seed failed: ${seed.stderr || seed.stdout}`);

  const db = new pg.Client({ connectionString: TEST_DB });
  await db.connect();

  // Remove only this suite's earlier artefacts (scoped by product slug / customer email / admin email).
  await db.query(`DELETE FROM stock_adjustments WHERE product_id IN (SELECT id FROM products WHERE slug LIKE 'hard-test-%')`);
  await db.query(`DELETE FROM order_fulfilment_history WHERE order_id IN (SELECT id FROM orders WHERE contact_email LIKE '%@urj-hard.invalid')`);
  await db.query(`DELETE FROM order_status_history WHERE order_id IN (SELECT id FROM orders WHERE contact_email LIKE '%@urj-hard.invalid')`);
  await db.query(`DELETE FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE contact_email LIKE '%@urj-hard.invalid')`);
  await db.query(`DELETE FROM orders WHERE contact_email LIKE '%@urj-hard.invalid'`);
  await db.query(`DELETE FROM products WHERE slug LIKE 'hard-test-%'`);
  await db.query(`DELETE FROM admin_users WHERE email LIKE '%@urj-hard.invalid'`);

  const run = randomBytes(3).toString('hex');
  const superEmail = `hard.super.${run}@urj-hard.invalid`;
  const superPassword = `HardSup3r-${randomBytes(8).toString('hex')}!`;
  const readerEmail = `hard.reader.${run}@urj-hard.invalid`;
  const readerPassword = `HardRead4-${randomBytes(8).toString('hex')}!`;
  const prov = await runScript('src/admin/provision.ts', ['--email', superEmail, '--name', 'Hardening Super', '--role', 'super_admin', '--confirm'], {
    ADMIN_PROVISION_PASSWORD: superPassword
  });
  assert.equal(prov.status, 0, prov.stderr || prov.stdout);

  const port = 5200 + Math.floor(Math.random() * 50);
  const API = `http://127.0.0.1:${port}/api`;
  const server = startServer(port);
  const brokenPort = port + 50;
  const BROKEN_API = `http://127.0.0.1:${brokenPort}/api`;
  const brokenServer = startServer(brokenPort, { MEDIA_STORAGE_DIR: brokenMediaPath });
  const cloud = await startFakeCloudinary();
  const cloudPort = port + 100;
  const CLOUD_API = `http://127.0.0.1:${cloudPort}/api`;
  const cloudServer = startServer(cloudPort, cloud.env);

  try {
    await Promise.all([waitFor(API), waitFor(BROKEN_API), waitFor(CLOUD_API)]);
    const anon = new Browser(API);
    const superAdmin = new Browser(API);
    const reader = new Browser(API);
    assert.equal((await superAdmin.call('POST', '/admin/auth/login', { email: superEmail, password: superPassword })).status, 200);
    assert.equal(
      (await superAdmin.call('POST', '/admin/users', { email: readerEmail, fullName: 'Hardening Reader', password: readerPassword, role: 'admin' })).status,
      201
    );
    assert.equal((await reader.call('POST', '/admin/auth/login', { email: readerEmail, password: readerPassword })).status, 200);

    const cats = await superAdmin.call('GET', '/admin/store/categories');
    const categoryId = cats.data[0].id as string;
    const mkProduct = async (suffix: string, stock: number) => {
      const res = await superAdmin.call('POST', '/admin/store/products', {
        categoryId,
        name: `Hardening ${suffix}`,
        slug: `hard-test-${run}-${suffix}`,
        currency: 'USD',
        basePrice: '100.00',
        isPublished: true,
        isDemo: true,
        initialVariant: { sku: `HARD-${run}-${suffix}`.toUpperCase(), stockQuantity: stock }
      });
      assert.equal(res.status, 201, JSON.stringify(res.json));
      const detail = await superAdmin.call('GET', `/admin/store/products/${res.data.id}`);
      return { id: res.data.id as string, slug: res.data.slug as string, variantId: detail.data.variants[0].id as string, sku: detail.data.variants[0].sku as string };
    };
    const productA = await mkProduct('a', 10);
    const productB = await mkProduct('b', 10);
    const imageCount = async (productId: string) =>
      (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM product_images WHERE product_id = $1', [productId])).rows[0].n;
    const mediaFiles = () => (existsSync(join(mediaDir, 'products')) ? readdirSync(join(mediaDir, 'products')).filter((f) => !f.startsWith('.')) : []);

    // ===================================================================================================
    console.log('Product images');
    const png = makePng(4, 3);
    let firstImage = { id: '', src: '' };

    await check('valid PNG upload is stored, sized from its header and served same-origin', async () => {
      const res = await superAdmin.upload('POST', `/admin/store/products/${productA.id}/images/upload?alt=${encodeURIComponent('Front view')}`, png, 'image/png');
      assert.equal(res.status, 201, JSON.stringify(res.json));
      assert.match(res.data.src, /^\/api\/media\/products\/[0-9a-f-]{36}\.png$/);
      assert.equal(res.data.width, 4);
      assert.equal(res.data.height, 3);
      assert.equal(res.data.alt, 'Front view');
      firstImage = { id: res.data.id, src: res.data.src };
      const served = await fetch(`http://127.0.0.1:${port}${res.data.src}`);
      assert.equal(served.status, 200);
      assert.equal(served.headers.get('content-type'), 'image/png');
      assert.equal(served.headers.get('x-content-type-options'), 'nosniff');
      assert.ok(Buffer.from(await served.arrayBuffer()).equals(png));
    });

    await check('invalid uploads are rejected (type, spoofed content, SVG, empty, oversize, missing alt)', async () => {
      const path = `/admin/store/products/${productA.id}/images/upload?alt=x`;
      const before = await imageCount(productA.id);
      const filesBefore = mediaFiles().length;
      assert.equal((await superAdmin.upload('POST', path, png, 'image/jpeg')).status, 415, 'PNG declared as JPEG');
      assert.equal((await superAdmin.upload('POST', path, Buffer.from('not an image at all'), 'image/png')).status, 415, 'text as PNG');
      assert.equal((await superAdmin.upload('POST', path, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'image/svg+xml')).status, 415, 'SVG');
      assert.equal((await superAdmin.upload('POST', path, Buffer.from('GIF89a'), 'image/gif')).status, 415, 'GIF');
      assert.equal((await superAdmin.upload('POST', path, Buffer.alloc(0), 'image/png')).status, 400, 'empty');
      const big = Buffer.concat([png, Buffer.alloc(5 * 1024 * 1024 + 10)]);
      assert.equal((await superAdmin.upload('POST', path, big, 'image/png')).status, 413, 'oversize');
      assert.equal((await superAdmin.upload('POST', `/admin/store/products/${productA.id}/images/upload`, png, 'image/png')).status, 400, 'missing alt');
      const corrupt = Buffer.concat([png.subarray(0, 8), Buffer.from('garbage-header-bytes-here')]);
      assert.equal((await superAdmin.upload('POST', path, corrupt, 'image/png')).status, 400, 'corrupt header');
      assert.equal(await imageCount(productA.id), before, 'no rows created by failed uploads');
      assert.equal(mediaFiles().length, filesBefore, 'no files left by failed uploads');
    });

    await check('read-only admin, anonymous and cross-site uploads are refused', async () => {
      const path = `/admin/store/products/${productA.id}/images/upload?alt=x`;
      assert.equal((await anon.upload('POST', path, png, 'image/png')).status, 401);
      assert.equal((await reader.upload('POST', path, png, 'image/png')).status, 403);
      assert.equal((await superAdmin.upload('POST', path, png, 'image/png', { origin: 'https://evil.example' })).status, 403);
      assert.equal((await superAdmin.upload('POST', path, png, 'image/png', { origin: '', 'sec-fetch-site': 'cross-site' })).status, 403);
      assert.equal((await superAdmin.upload('POST', `/admin/store/products/${randomUUID()}/images/upload?alt=x`, png, 'image/png')).status, 404);
    });

    await check('storage failure returns 503 and leaves product records untouched', async () => {
      const broken = new Browser(BROKEN_API);
      assert.equal((await broken.call('POST', '/admin/auth/login', { email: superEmail, password: superPassword })).status, 200);
      const before = await imageCount(productA.id);
      const res = await broken.upload('POST', `/admin/store/products/${productA.id}/images/upload?alt=x`, png, 'image/png');
      assert.equal(res.status, 503, JSON.stringify(res.json));
      assert.equal(res.json.error.code, 'STORAGE_UNAVAILABLE');
      const replace = await broken.upload('PUT', `/admin/store/products/${productA.id}/images/${firstImage.id}/file`, makeJpeg(8, 8), 'image/jpeg');
      assert.equal(replace.status, 503);
      assert.equal(await imageCount(productA.id), before);
      const row = await db.query<{ src: string }>('SELECT src FROM product_images WHERE id = $1', [firstImage.id]);
      assert.equal(row.rows[0].src, firstImage.src, 'existing image still points at its original file');
    });

    await check('external and traversal image paths are rejected; site paths accepted', async () => {
      const path = `/admin/store/products/${productA.id}/images`;
      for (const src of ['https://evil.example/x.jpg', '//evil.example/x.jpg', '/images/../secret.jpg', 'javascript:alert(1)', '/api/media/products/../../x.png']) {
        assert.equal((await superAdmin.call('POST', path, { src, alt: 'x' })).status, 400, src);
      }
      const ok = await superAdmin.call('POST', path, { src: '/images/urj/store-dress.jpg', alt: 'Site asset' });
      assert.equal(ok.status, 201, JSON.stringify(ok.json));
    });

    let jpegId = '';
    await check('replacing an image swaps the file atomically and deletes the old file', async () => {
      const up = await superAdmin.upload('POST', `/admin/store/products/${productA.id}/images/upload?alt=${encodeURIComponent('Side view')}`, png, 'image/png');
      assert.equal(up.status, 201);
      jpegId = up.data.id;
      const oldSrc = up.data.src as string;
      const res = await superAdmin.upload('PUT', `/admin/store/products/${productA.id}/images/${jpegId}/file`, makeJpeg(640, 480), 'image/jpeg');
      assert.equal(res.status, 200, JSON.stringify(res.json));
      assert.equal(res.data.image.id, jpegId);
      assert.equal(res.data.image.alt, 'Side view', 'alt text kept');
      assert.equal(res.data.image.width, 640);
      assert.match(res.data.image.src, /\.jpg$/);
      assert.equal(res.data.previousFileRemoved, true);
      assert.equal((await fetch(`http://127.0.0.1:${port}${oldSrc}`)).status, 404);
      assert.equal((await fetch(`http://127.0.0.1:${port}${res.data.image.src}`)).status, 200);
    });

    await check('a failed replacement keeps the original image intact', async () => {
      const before = await db.query<{ src: string }>('SELECT src FROM product_images WHERE id = $1', [jpegId]);
      const files = mediaFiles().length;
      const res = await superAdmin.upload('PUT', `/admin/store/products/${productA.id}/images/${jpegId}/file`, Buffer.from('nope'), 'image/jpeg');
      assert.equal(res.status, 415);
      const after = await db.query<{ src: string }>('SELECT src FROM product_images WHERE id = $1', [jpegId]);
      assert.equal(after.rows[0].src, before.rows[0].src);
      assert.equal(mediaFiles().length, files);
      assert.equal((await fetch(`http://127.0.0.1:${port}${before.rows[0].src}`)).status, 200);
    });

    await check('resource-level authorization: an image cannot be changed through another product', async () => {
      assert.equal((await superAdmin.call('PATCH', `/admin/store/products/${productB.id}/images/${firstImage.id}`, { alt: 'hijack' })).status, 404);
      assert.equal((await superAdmin.call('DELETE', `/admin/store/products/${productB.id}/images/${firstImage.id}`)).status, 404);
      assert.equal((await superAdmin.upload('PUT', `/admin/store/products/${productB.id}/images/${firstImage.id}/file`, png, 'image/png')).status, 404);
      const row = await db.query<{ product_id: string; alt: string }>('SELECT product_id, alt FROM product_images WHERE id = $1', [firstImage.id]);
      assert.equal(row.rows[0].product_id, productA.id);
      assert.equal(row.rows[0].alt, 'Front view');
    });

    await check('alt text update and reordering persist, are audited and reach the public Store', async () => {
      const upd = await superAdmin.call('PATCH', `/admin/store/products/${productA.id}/images/${jpegId}`, { alt: 'Side view, updated' });
      assert.equal(upd.status, 200);
      const detail = await superAdmin.call('GET', `/admin/store/products/${productA.id}`);
      const ids = (detail.data.images as { id: string }[]).map((i) => i.id);
      assert.equal((await superAdmin.call('PATCH', `/admin/store/products/${productA.id}/images/order`, { imageIds: ids.slice(1) })).status, 409, 'partial list');
      assert.equal((await superAdmin.call('PATCH', `/admin/store/products/${productA.id}/images/order`, { imageIds: [ids[0], ids[0]] })).status, 400, 'duplicates');
      const reversed = [...ids].reverse();
      const re = await superAdmin.call('PATCH', `/admin/store/products/${productA.id}/images/order`, { imageIds: reversed });
      assert.equal(re.status, 200);
      assert.deepEqual((re.data as { id: string }[]).map((i) => i.id), reversed);
      const pub = await anon.call('GET', `/store/products/${productA.slug}`);
      assert.equal(pub.status, 200);
      const expectedFirst = (re.data as { src: string }[])[0].src;
      assert.equal(pub.data.images[0].src, expectedFirst);
      const audit = await db.query<{ metadata: any }>(`SELECT metadata FROM admin_audit_logs WHERE action = 'product.image_updated' AND entity_id = $1`, [jpegId]);
      assert.equal(audit.rows[0].metadata.before.alt, 'Side view');
      assert.equal(audit.rows[0].metadata.after.alt, 'Side view, updated');
    });

    await check('deleting an uploaded image removes the row and its file; site assets are never deleted', async () => {
      const res = await superAdmin.call('DELETE', `/admin/store/products/${productA.id}/images/${firstImage.id}`);
      assert.equal(res.status, 200);
      assert.equal(res.data.fileRemoved, true);
      assert.equal((await fetch(`http://127.0.0.1:${port}${firstImage.src}`)).status, 404);
      const site = await db.query<{ id: string }>(`SELECT id FROM product_images WHERE product_id = $1 AND src LIKE '/images/%'`, [productA.id]);
      const del = await superAdmin.call('DELETE', `/admin/store/products/${productA.id}/images/${site.rows[0].id}`);
      assert.equal(del.data.fileRemoved, false);
    });

    await check('deleting a shared managed image keeps the file until the last product removes it', async () => {
      const up = await superAdmin.upload(
        'POST',
        `/admin/store/products/${productA.id}/images/upload?alt=Shared%20image`,
        makePng(32, 32),
        'image/png'
      );
      assert.equal(up.status, 201);
      const sharedSrc = up.data.src as string;
      const attach = await superAdmin.call('POST', `/admin/store/products/${productB.id}/images`, {
        src: sharedSrc,
        alt: 'Shared on product B'
      });
      assert.equal(attach.status, 201);
      const delA = await superAdmin.call('DELETE', `/admin/store/products/${productA.id}/images/${up.data.id}`);
      assert.equal(delA.status, 200);
      assert.equal(delA.data.fileRemoved, false);
      assert.equal((await fetch(`http://127.0.0.1:${port}${sharedSrc}`)).status, 200);
      const delB = await superAdmin.call('DELETE', `/admin/store/products/${productB.id}/images/${attach.data.id}`);
      assert.equal(delB.status, 200);
      assert.equal(delB.data.fileRemoved, true);
      assert.equal((await fetch(`http://127.0.0.1:${port}${sharedSrc}`)).status, 404);
    });

    await check('media route only serves server-named files', async () => {
      for (const p of ['/api/media/products/..%2F..%2Fpackage.json', '/api/media/products/evil.svg', `/api/media/products/${randomUUID()}.png`]) {
        assert.equal((await fetch(`http://127.0.0.1:${port}${p}`)).status, 404, p);
      }
    });

    await check('orphan cleanup reports in dry run and deletes only unreferenced old files with --apply', async () => {
      const orphan = `${randomUUID()}.png`;
      const recent = `${randomUUID()}.png`;
      writeFileSync(join(mediaDir, 'products', orphan), png);
      writeFileSync(join(mediaDir, 'products', recent), png);
      const old = new Date(Date.now() - 3 * 60 * 60 * 1000);
      utimesSync(join(mediaDir, 'products', orphan), old, old);
      const referenced = await db.query<{ src: string }>(`SELECT src FROM product_images WHERE src LIKE '/api/media/%' LIMIT 1`);
      const dry = await runScript('src/admin/mediaCleanup.ts');
      assert.equal(dry.status, 0, dry.stderr);
      assert.match(dry.stdout, new RegExp(`would delete ${orphan}`));
      assert.ok(existsSync(join(mediaDir, 'products', orphan)), 'dry run keeps files');
      const apply = await runScript('src/admin/mediaCleanup.ts', ['--apply']);
      assert.equal(apply.status, 0, apply.stderr);
      assert.ok(!existsSync(join(mediaDir, 'products', orphan)), 'orphan deleted');
      assert.ok(existsSync(join(mediaDir, 'products', recent)), 'recent unreferenced file kept (grace period)');
      const refName = referenced.rows[0].src.split('/').pop()!;
      assert.ok(existsSync(join(mediaDir, 'products', refName)), 'referenced file kept');
    });

    // ===================================================================================================
    console.log('Inventory');
    const stockOf = async (variantId: string) =>
      (await db.query<{ q: number }>('SELECT stock_quantity AS q FROM product_variants WHERE id = $1', [variantId])).rows[0].q;

    await check('repeating an adjustment with the same request id applies it once', async () => {
      const requestId = randomUUID();
      const body = { variantId: productA.variantId, mode: 'delta', value: 3, reason: 'restock', requestId };
      const first = await superAdmin.call('POST', '/admin/store/inventory/adjust', body);
      assert.equal(first.status, 201, JSON.stringify(first.json));
      assert.equal(first.data.replayed, false);
      const again = await superAdmin.call('POST', '/admin/store/inventory/adjust', body);
      assert.equal(again.data.replayed, true);
      assert.equal(again.data.adjustmentId, first.data.adjustmentId);
      assert.equal(await stockOf(productA.variantId), 13);
    });

    await check('concurrent duplicates of one request id produce exactly one adjustment', async () => {
      const requestId = randomUUID();
      const body = { variantId: productA.variantId, mode: 'delta', value: 1, reason: 'restock', requestId };
      const results = await Promise.all(Array.from({ length: 6 }, () => superAdmin.call('POST', '/admin/store/inventory/adjust', body)));
      assert.ok(results.every((r) => r.status === 201), JSON.stringify(results.map((r) => r.status)));
      assert.equal(results.filter((r) => r.data.replayed === false).length, 1);
      const rows = await db.query('SELECT 1 FROM stock_adjustments WHERE request_id = $1', [requestId]);
      assert.equal(rows.rowCount, 1);
      assert.equal(await stockOf(productA.variantId), 14);
    });

    await check('request id reuse for another variant, forged order_cancelled reason and negative stock are rejected', async () => {
      const requestId = randomUUID();
      assert.equal((await superAdmin.call('POST', '/admin/store/inventory/adjust', { variantId: productA.variantId, mode: 'delta', value: 1, reason: 'restock', requestId })).status, 201);
      assert.equal((await superAdmin.call('POST', '/admin/store/inventory/adjust', { variantId: productB.variantId, mode: 'delta', value: 1, reason: 'restock', requestId })).status, 409);
      assert.equal((await superAdmin.call('POST', '/admin/store/inventory/adjust', { variantId: productA.variantId, mode: 'delta', value: 1, reason: 'order_cancelled' })).status, 400);
      const neg = await superAdmin.call('POST', '/admin/store/inventory/adjust', { variantId: productB.variantId, mode: 'delta', value: -11, reason: 'damaged' });
      assert.equal(neg.status, 409);
      assert.equal(await stockOf(productB.variantId), 10);
    });

    await check('concurrent mixed adjustments never lose updates or go negative', async () => {
      await superAdmin.call('POST', '/admin/store/inventory/adjust', { variantId: productB.variantId, mode: 'set', value: 5, reason: 'manual_correction' });
      const ops = Array.from({ length: 10 }, (_, i) =>
        superAdmin.call('POST', '/admin/store/inventory/adjust', { variantId: productB.variantId, mode: 'delta', value: i % 2 ? 1 : -1, reason: 'manual_correction' })
      );
      const results = await Promise.all(ops);
      const ok = results.filter((r) => r.status === 201).length;
      assert.ok(results.every((r) => r.status === 201 || r.status === 409));
      const final = await stockOf(productB.variantId);
      assert.ok(final >= 0);
      const chain = await db.query<{ previous_quantity: number; new_quantity: number; delta: number }>(
        'SELECT previous_quantity, new_quantity, delta FROM stock_adjustments WHERE variant_id = $1 ORDER BY id',
        [productB.variantId]
      );
      for (let i = 1; i < chain.rows.length; i++) {
        assert.equal(chain.rows[i].previous_quantity, chain.rows[i - 1].new_quantity, 'history chain is continuous');
      }
      assert.equal(chain.rows[chain.rows.length - 1].new_quantity, final);
      assert.equal(ok, 10, 'with 5 units and ±1 steps all ten succeed');
    });

    await check('stock history supports search, reason, actor, date filters and pagination', async () => {
      const bySku = await superAdmin.call('GET', `/admin/store/inventory/adjustments?q=${encodeURIComponent(productB.sku)}&limit=5`);
      assert.equal(bySku.status, 200);
      assert.ok(bySku.data.every((a: any) => a.sku === productB.sku));
      assert.ok(bySku.json.meta.total >= 12);
      assert.equal(bySku.data.length, 5);
      const page2 = await superAdmin.call('GET', `/admin/store/inventory/adjustments?q=${encodeURIComponent(productB.sku)}&limit=5&offset=5`);
      assert.equal(page2.data.length, 5);
      assert.ok(!page2.data.some((a: any) => bySku.data.some((b: any) => b.id === a.id)), 'pages do not overlap');
      const byReason = await superAdmin.call('GET', `/admin/store/inventory/adjustments?reason=manual_correction&productId=${productB.id}`);
      assert.ok(byReason.data.length > 0 && byReason.data.every((a: any) => a.reason === 'manual_correction'));
      const byActor = await superAdmin.call('GET', `/admin/store/inventory/adjustments?actor=${encodeURIComponent(superEmail)}&productId=${productB.id}`);
      assert.equal(byActor.json.meta.total, bySku.json.meta.total);
      const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      const future = await superAdmin.call('GET', `/admin/store/inventory/adjustments?from=${tomorrow}&productId=${productB.id}`);
      assert.equal(future.json.meta.total, 0);
      assert.equal((await superAdmin.call('GET', '/admin/store/inventory/adjustments?from=2026-13-40')).status, 400);
      const injection = await superAdmin.call('GET', `/admin/store/inventory/adjustments?q=${encodeURIComponent("' OR 1=1 --")}`);
      assert.equal(injection.status, 200);
      assert.equal(injection.json.meta.total, 0);
    });

    // ===================================================================================================
    console.log('Orders');
    const placeOrder = async (variantId: string, quantity: number) => {
      const b = new Browser(API);
      assert.equal((await b.call('POST', '/store/cart/items', { variantId, quantity })).status, 201);
      const ord = await b.call('POST', '/store/orders', {
        idempotencyKey: randomUUID(),
        contact: { name: 'Hardening Customer', email: 'buyer@urj-hard.invalid', phone: '+44 20 5555 0199' },
        fulfilmentMethod: 'collection'
      });
      assert.equal(ord.status, 201, JSON.stringify(ord.json));
      return ord.data.reference as string;
    };

    await check('cancellation restores reserved stock by default, exactly once, linked to the order', async () => {
      const before = await stockOf(productA.variantId);
      const ref = await placeOrder(productA.variantId, 2);
      assert.equal(await stockOf(productA.variantId), before - 2, 'checkout reserved stock');
      const res = await superAdmin.call('POST', `/admin/store/orders/${ref}/status`, { status: 'CANCELLED' });
      assert.equal(res.status, 200, JSON.stringify(res.json));
      assert.equal(res.data.stockRestored, true);
      assert.equal(await stockOf(productA.variantId), before);
      const again = await superAdmin.call('POST', `/admin/store/orders/${ref}/status`, { status: 'CANCELLED' });
      assert.equal(again.status, 409);
      assert.equal(await stockOf(productA.variantId), before, 'second cancellation changes nothing');
      const order = await superAdmin.call('GET', `/admin/store/orders/${ref}`);
      assert.equal(order.data.stockRestoration.restored, true);
      assert.equal(order.data.stockRestoration.items[0].quantity, 2);
      const adj = await db.query('SELECT 1 FROM stock_adjustments WHERE order_id = $1', [order.data.id]);
      assert.equal(adj.rowCount, 1);
    });

    await check('concurrent cancellations: one succeeds, stock restored once', async () => {
      const before = await stockOf(productA.variantId);
      const ref = await placeOrder(productA.variantId, 3);
      const results = await Promise.all(Array.from({ length: 5 }, () => superAdmin.call('POST', `/admin/store/orders/${ref}/status`, { status: 'CANCELLED' })));
      assert.equal(results.filter((r) => r.status === 200).length, 1, JSON.stringify(results.map((r) => r.status)));
      assert.ok(results.every((r) => r.status === 200 || r.status === 409));
      assert.equal(await stockOf(productA.variantId), before);
      const hist = await db.query(`SELECT 1 FROM order_status_history h JOIN orders o ON o.id = h.order_id WHERE o.reference = $1 AND h.status = 'CANCELLED'`, [ref]);
      assert.equal(hist.rowCount, 1);
    });

    await check('database guard rejects a second restock row for the same order and variant', async () => {
      const ord = await db.query<{ id: string }>(
        `SELECT o.id FROM orders o
          WHERE o.contact_email = 'buyer@urj-hard.invalid' AND o.status = 'CANCELLED'
            AND EXISTS (SELECT 1 FROM stock_adjustments sa WHERE sa.order_id = o.id AND sa.variant_id = $1)
          LIMIT 1`,
        [productA.variantId]
      );
      await assert.rejects(
        db.query(
          `INSERT INTO stock_adjustments (variant_id, product_id, previous_quantity, new_quantity, delta, reason, actor_label, order_id)
           VALUES ($1, $2, 0, 1, 1, 'order_cancelled', 'test', $3)`,
          [productA.variantId, productA.id, ord.rows[0].id]
        ),
        (err: { code?: string }) => err.code === '23505'
      );
    });

    await check('opting out of restock requires a note and leaves stock reserved', async () => {
      const before = await stockOf(productA.variantId);
      const ref = await placeOrder(productA.variantId, 1);
      assert.equal((await superAdmin.call('POST', `/admin/store/orders/${ref}/status`, { status: 'CANCELLED', restockItems: false })).status, 400);
      assert.equal((await superAdmin.call('POST', `/admin/store/orders/${ref}/status`, { status: 'CONFIRMED', restockItems: true })).status, 400);
      const res = await superAdmin.call('POST', `/admin/store/orders/${ref}/status`, { status: 'CANCELLED', restockItems: false, note: 'Item damaged in storage' });
      assert.equal(res.status, 200);
      assert.equal(res.data.stockRestored, false);
      assert.equal(await stockOf(productA.variantId), before - 1);
      assert.equal(res.data.order.stockRestoration.restored, false);
    });

    await check('fulfilled orders cannot be cancelled; history is attributed and order snapshots are preserved', async () => {
      const ref = await placeOrder(productA.variantId, 1);
      assert.equal((await superAdmin.call('POST', `/admin/store/orders/${ref}/status`, { status: 'CONFIRMED' })).status, 200);
      assert.equal((await superAdmin.call('POST', `/admin/store/orders/${ref}/status`, { status: 'FULFILLED' })).status, 200);
      const stock = await stockOf(productA.variantId);
      assert.equal((await superAdmin.call('POST', `/admin/store/orders/${ref}/status`, { status: 'CANCELLED' })).status, 400);
      assert.equal(await stockOf(productA.variantId), stock);
      await superAdmin.call('PATCH', `/admin/store/products/${productA.id}`, { basePrice: '999.00', name: 'Renamed after sale' });
      const order = await superAdmin.call('GET', `/admin/store/orders/${ref}`);
      assert.equal(order.data.items[0].unitPrice, '100.0000', 'price snapshot unchanged');
      assert.equal(order.data.items[0].productName, 'Hardening a', 'name snapshot unchanged');
      assert.ok(order.data.history.filter((h: any) => h.status !== 'PENDING_REVIEW').every((h: any) => h.changedBy === superEmail));
      assert.equal((await reader.call('POST', `/admin/store/orders/${ref}/status`, { status: 'CANCELLED' })).status, 403);
    });

    // ===================================================================================================
    console.log('Audit log');
    await check('audit log is restricted to super_admin (direct API calls)', async () => {
      assert.equal((await anon.call('GET', '/admin/audit-logs')).status, 401);
      assert.equal((await reader.call('GET', '/admin/audit-logs')).status, 403);
      assert.equal((await reader.call('GET', '/admin/audit-logs/facets')).status, 403);
      assert.equal((await superAdmin.call('GET', '/admin/audit-logs')).status, 200);
    });

    await check('audit filters by action, entity, administrator, search and date; pagination is consistent', async () => {
      const facets = await superAdmin.call('GET', '/admin/audit-logs/facets');
      assert.equal(facets.status, 200);
      const actions = (facets.data.actions as { value: string }[]).map((a) => a.value);
      for (const a of ['product.image_uploaded', 'product.image_replaced', 'product.images_reordered', 'inventory.adjusted', 'order.status_changed']) {
        assert.ok(actions.includes(a), `facet missing ${a}`);
      }
      const superId = (facets.data.actors as { id: string; email: string }[]).find((a) => a.email === superEmail)!.id;
      const byAction = await superAdmin.call('GET', '/admin/audit-logs?action=product.image_replaced');
      assert.ok(byAction.data.length > 0 && byAction.data.every((e: any) => e.action === 'product.image_replaced'));
      assert.ok(byAction.data[0].metadata.before.src && byAction.data[0].metadata.after.src);
      const byEntity = await superAdmin.call('GET', `/admin/audit-logs?entityType=product_image&entityId=${jpegId}`);
      assert.ok(byEntity.data.length >= 3 && byEntity.data.every((e: any) => e.entityId === jpegId));
      const byActor = await superAdmin.call('GET', `/admin/audit-logs?actorId=${superId}&limit=100`);
      assert.ok(byActor.data.every((e: any) => e.actorAdminId === superId));
      assert.equal(byActor.data[0].actorName, 'Hardening Super');
      const search = await superAdmin.call('GET', `/admin/audit-logs?q=${encodeURIComponent(productA.sku)}`);
      assert.ok(search.json.meta.total > 0);
      const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      assert.equal((await superAdmin.call('GET', `/admin/audit-logs?from=${tomorrow}`)).json.meta.total, 0);
      assert.equal((await superAdmin.call('GET', '/admin/audit-logs?from=2026-12-20&to=2026-12-01')).status, 400);
      assert.equal((await superAdmin.call('GET', '/admin/audit-logs?action=DROP%20TABLE')).status, 400);
      const p1 = await superAdmin.call('GET', `/admin/audit-logs?actorId=${superId}&limit=3&offset=0`);
      const p2 = await superAdmin.call('GET', `/admin/audit-logs?actorId=${superId}&limit=3&offset=3`);
      assert.equal(p1.data.length, 3);
      assert.equal(p1.json.meta.total, p2.json.meta.total);
      assert.ok(!p2.data.some((e: any) => p1.data.some((f: any) => f.id === e.id)));
    });

    await check('audit output redacts secrets and customer contact/payment fields', async () => {
      await db.query(
        `INSERT INTO admin_audit_logs (actor_label, action, entity_type, entity_id, metadata)
         VALUES ('system', 'test.redaction', 'order', $1, $2::jsonb)`,
        [`redact-${run}`, JSON.stringify({ reference: 'URJ-TEST0000', password: 'p', contactEmail: 'c@x', nested: { cardNumber: '4111', phone: '1' }, note: 'kept' })]
      );
      const res = await superAdmin.call('GET', `/admin/audit-logs?entityId=redact-${run}`);
      const meta = res.data[0].metadata;
      assert.equal(meta.password, '[redacted]');
      assert.equal(meta.contactEmail, '[redacted]');
      assert.equal(meta.nested.cardNumber, '[redacted]');
      assert.equal(meta.nested.phone, '[redacted]');
      assert.equal(meta.note, 'kept');
      assert.equal(meta.reference, 'URJ-TEST0000');
    });

    await check('cross-site mutations are rejected on inventory, orders and images', async () => {
      const evil = { origin: 'https://evil.example' };
      assert.equal((await superAdmin.call('POST', '/admin/store/inventory/adjust', { variantId: productA.variantId, mode: 'delta', value: 1, reason: 'restock' }, evil)).status, 403);
      assert.equal((await superAdmin.call('PATCH', `/admin/store/products/${productA.id}/images/order`, { imageIds: [randomUUID()] }, evil)).status, 403);
      assert.equal((await superAdmin.call('POST', '/admin/store/orders/URJ-AAAA2222/status', { status: 'CONFIRMED' }, { origin: '', 'sec-fetch-site': 'cross-site' })).status, 403);
    });

    // ===================================================================================================
    console.log('Cloudinary storage (local stand-in)');
    const cloudAdmin = new Browser(CLOUD_API);
    assert.equal((await cloudAdmin.call('POST', '/admin/auth/login', { email: superEmail, password: superPassword })).status, 200);
    const productC = await mkProduct('cloud', 1);
    const cloudUpload = `/admin/store/products/${productC.id}/images/upload?alt=Cloud%20image`;
    const cloudId = (src: string) => `${FAKE_CLOUD.folder}/${src.slice(src.lastIndexOf('/') + 1, src.lastIndexOf('.'))}`;
    const servedByCloud = (src: string) => fetch(`http://127.0.0.1:${cloudPort}${src}`);
    let cloudImage = { id: '', src: '' };

    await check('an upload goes to Cloudinary, keeps the same URL format and is served same-origin', async () => {
      const localBefore = mediaFiles().length;
      const res = await cloudAdmin.upload('POST', cloudUpload, png, 'image/png');
      assert.equal(res.status, 201, JSON.stringify(res.json));
      assert.match(res.data.src, /^\/api\/media\/products\/[0-9a-f-]{36}\.png$/);
      cloudImage = { id: res.data.id, src: res.data.src };
      assert.ok(cloud.files.get(cloudId(cloudImage.src))?.bytes.equals(png), 'stored unmodified');
      assert.equal(mediaFiles().length, localBefore, 'nothing written to local disk');
      const served = await servedByCloud(cloudImage.src);
      assert.equal(served.status, 200);
      assert.equal(served.headers.get('content-type'), 'image/png', 'type comes from our extension, not from the provider');
      assert.equal(served.headers.get('x-content-type-options'), 'nosniff');
      assert.ok(Buffer.from(await served.arrayBuffer()).equals(png));
      assert.equal(cloud.state.unauthorised, 0);
    });

    await check('images already on disk keep working after the switch to Cloudinary', async () => {
      const local = await superAdmin.upload('POST', cloudUpload, makePng(9, 9), 'image/png');
      assert.equal(local.status, 201);
      assert.ok(!cloud.files.has(cloudId(local.data.src)));
      assert.equal((await servedByCloud(local.data.src)).status, 200);
      const removed = await cloudAdmin.call('DELETE', `/admin/store/products/${productC.id}/images/${local.data.id}`);
      assert.equal(removed.data.fileRemoved, true);
      assert.equal((await servedByCloud(local.data.src)).status, 404);
    });

    await check('invalid files never reach Cloudinary', async () => {
      const stored = cloud.files.size;
      assert.equal((await cloudAdmin.upload('POST', cloudUpload, Buffer.from('not an image'), 'image/png')).status, 415);
      assert.equal((await cloudAdmin.upload('POST', cloudUpload, png, 'image/jpeg')).status, 415);
      assert.equal((await cloudAdmin.upload('POST', cloudUpload, Buffer.concat([png, Buffer.alloc(5 * 1024 * 1024 + 10)]), 'image/png')).status, 413);
      assert.equal(cloud.files.size, stored);
    });

    await check('Cloudinary failures return 503, leak nothing and leave records and files untouched', async () => {
      const rows = await imageCount(productC.id);
      const stored = cloud.files.size;
      for (const mode of ['down', 'reject', 'renamed'] as const) {
        cloud.state.mode = mode;
        const res = await cloudAdmin.upload('POST', cloudUpload, png, 'image/png');
        assert.equal(res.status, 503, mode);
        assert.equal(res.json.error.code, 'STORAGE_UNAVAILABLE');
        assert.ok(!JSON.stringify(res.json).includes(FAKE_CLOUD.secret));
        const replace = await cloudAdmin.upload('PUT', `/admin/store/products/${productC.id}/images/${cloudImage.id}/file`, makeJpeg(8, 8), 'image/jpeg');
        assert.equal(replace.status, 503, mode);
      }
      cloud.state.mode = 'down';
      const unavailable = await servedByCloud(cloudImage.src);
      assert.equal(unavailable.status, 503, 'an outage is not reported as a missing image');
      assert.ok(!(unavailable.headers.get('cache-control') ?? '').includes('immutable'), 'an outage is never cached');
      cloud.state.mode = 'ok';
      assert.equal(await imageCount(productC.id), rows);
      assert.equal(cloud.files.size, stored, 'no half-finished uploads left behind');
      assert.equal((await servedByCloud(cloudImage.src)).status, 200);
      assert.ok(!cloudServer.log().includes(FAKE_CLOUD.secret), 'secret not logged');
    });

    await check('replacing and deleting remove the old Cloudinary file', async () => {
      const oldSrc = cloudImage.src;
      const res = await cloudAdmin.upload('PUT', `/admin/store/products/${productC.id}/images/${cloudImage.id}/file`, makeJpeg(64, 48), 'image/jpeg');
      assert.equal(res.status, 200, JSON.stringify(res.json));
      assert.equal(res.data.previousFileRemoved, true);
      assert.ok(!cloud.files.has(cloudId(oldSrc)));
      assert.equal((await servedByCloud(oldSrc)).status, 404);
      const newSrc = res.data.image.src as string;
      assert.equal((await servedByCloud(newSrc)).headers.get('content-type'), 'image/jpeg');
      const del = await cloudAdmin.call('DELETE', `/admin/store/products/${productC.id}/images/${cloudImage.id}`);
      assert.equal(del.data.fileRemoved, true);
      assert.ok(!cloud.files.has(cloudId(newSrc)));
    });

    await check('a failed Cloudinary delete is left for clean-up, which removes only old unreferenced files', async () => {
      const kept = await cloudAdmin.upload('POST', cloudUpload, png, 'image/png');
      const orphan = await cloudAdmin.upload('POST', cloudUpload, png, 'image/png');
      cloud.state.mode = 'down';
      const del = await cloudAdmin.call('DELETE', `/admin/store/products/${productC.id}/images/${orphan.data.id}`);
      cloud.state.mode = 'ok';
      assert.equal(del.status, 200);
      assert.equal(del.data.fileRemoved, false);
      const old = new Date(Date.now() - 3 * 3600_000).toISOString();
      for (const src of [kept.data.src, orphan.data.src]) cloud.files.get(cloudId(src))!.createdAt = old;
      const foreignId = `${FAKE_CLOUD.folder}/client-logo`;
      cloud.files.set(foreignId, { bytes: png, format: 'png', createdAt: old });
      const dry = await runScript('src/admin/mediaCleanup.ts', [], cloud.env);
      assert.equal(dry.status, 0, dry.stderr || dry.stdout);
      assert.ok(cloud.files.has(cloudId(orphan.data.src)), 'dry run deletes nothing');
      const real = await runScript('src/admin/mediaCleanup.ts', ['--apply'], cloud.env);
      assert.equal(real.status, 0, real.stderr || real.stdout);
      assert.ok(!cloud.files.has(cloudId(orphan.data.src)), 'orphan removed');
      assert.ok(cloud.files.has(cloudId(kept.data.src)), 'image in use kept');
      assert.ok(cloud.files.has(foreignId), 'files we did not create are kept');
    });
  } finally {
    await stop(server.child);
    await stop(brokenServer.child);
    await stop(cloudServer.child);
    await cloud.stop();
    // Keep the shared test catalogue as other suites expect it: hide this suite's products.
    await db
      .query(`UPDATE products SET is_published = false, archived_at = COALESCE(archived_at, now()) WHERE slug LIKE 'hard-test-%'`)
      .catch(() => undefined);
    await db.end();
    if (process.exitCode) console.error(server.log().slice(-3000));
    rmSync(mediaDir, { recursive: true, force: true });
  }

  console.log(`\n${passed} hardening checks passed.`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
