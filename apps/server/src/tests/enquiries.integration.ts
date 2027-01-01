/*
 * Phase 3E.6 customer enquiry integration test against a dedicated *_test PostgreSQL DB.
 */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const TEST_DB = process.env.TEST_DATABASE_URL;
if (!TEST_DB) {
  console.error('Set TEST_DATABASE_URL to a dedicated *_test PostgreSQL database. Refusing to run.');
  process.exit(1);
}
const url = new URL(TEST_DB);
const name = url.pathname.replace(/^\/+/, '').toLowerCase();
if (!['postgres:', 'postgresql:'].includes(url.protocol) || !name.endsWith('_test') || name === 'uniquerosejay') {
  console.error('TEST_DATABASE_URL must target uniquerosejay_test, never the application database.');
  process.exit(1);
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const port = 4880 + Math.floor(Math.random() * 40);
const api = `http://127.0.0.1:${port}/api`;
const env: NodeJS.ProcessEnv = {
  ...process.env,
  MEDIA_PROVIDER: 'local',
  DATABASE_URL: TEST_DB,
  PORT: String(port),
  NODE_ENV: 'test',
  CORS_ORIGINS: 'http://127.0.0.1:3010'
};
const tsx = resolve(root, '../../node_modules/tsx/dist/cli.mjs');

function run(script: string, args: string[] = [], extra: Record<string, string> = {}) {
  return spawnSync(process.execPath, [tsx, script, ...args], {
    cwd: root,
    env: { ...env, ...extra },
    encoding: 'utf8'
  });
}

class Browser {
  cookies = new Map<string, string>();
  async call(method: string, path: string, body?: unknown) {
    const res = await fetch(api + path, {
      method,
      headers: {
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(this.cookies.size ? { cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ') } : {}),
        origin: 'http://127.0.0.1:3010'
      },
      body: body ? JSON.stringify(body) : undefined
    });
    for (const line of res.headers.getSetCookie()) {
      const [pair] = line.split(';');
      const idx = pair.indexOf('=');
      const key = pair.slice(0, idx);
      const value = pair.slice(idx + 1);
      if (value) this.cookies.set(key, value);
      else this.cookies.delete(key);
    }
    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { error: { message: text } };
    }
    return { status: res.status, data: json.data, json };
  }
}

async function waitForServer() {
  const start = Date.now();
  while (Date.now() - start < 15000) {
    try {
      if ((await fetch(`${api}/health`)).ok) return;
    } catch {}
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 150));
  }
  throw new Error('Enquiry test server did not start');
}

async function main() {
  const migration = run('src/db/migrate.ts');
  assert.equal(migration.status, 0, migration.stderr || migration.stdout);
  const seed = run('src/db/seed-demo.ts');
  assert.equal(seed.status, 0, seed.stderr || seed.stdout);

  const db = new pg.Client({ connectionString: TEST_DB });
  await db.connect();
  await db.query('TRUNCATE notification_outbox, customer_enquiry_status_history, customer_enquiries RESTART IDENTITY CASCADE');
  await db.query(`TRUNCATE admin_audit_logs, admin_sessions, admin_users RESTART IDENTITY CASCADE`);

  const superEmail = `enquiry.super-${randomBytes(4).toString('hex')}@urj.invalid`;
  const superPassword = `EqSup3r-${randomBytes(8).toString('hex')}!`;
  const adminEmail = `enquiry.admin-${randomBytes(4).toString('hex')}@urj.invalid`;
  const adminPassword = `EqAdm1n-${randomBytes(8).toString('hex')}!`;

  const provision = run('src/admin/provision.ts', ['--email', superEmail, '--name', 'Enquiry Super', '--confirm'], { ADMIN_PROVISION_PASSWORD: superPassword });
  assert.equal(provision.status, 0, provision.stderr || provision.stdout);

  const server = spawn(process.execPath, [tsx, 'src/index.ts'], { cwd: root, env, stdio: 'pipe' });
  let serverLog = '';
  server.stdout.on('data', (chunk) => { serverLog += chunk; });
  server.stderr.on('data', (chunk) => { serverLog += chunk; });

  let passed = 0;
  const check = async (name: string, fn: () => Promise<void>) => {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  };

  try {
    await waitForServer();

    const publicBrowser = new Browser();
    let reference = '';
    await check('valid enquiry is stored and creates a not-configured notification outbox event', async () => {
      const res = await publicBrowser.call('POST', '/store/enquiries', {
        name: 'Phase 3E6 Customer',
        email: 'phase3e6@urj.invalid',
        phone: '+44 20 5555 0600',
        category: 'Store',
        message: 'Please record this isolated enquiry for Phase 3E6 verification.',
        website: ''
      });
      assert.equal(res.status, 201);
      reference = res.data.reference;
      assert.match(reference, /^URJ-EQ-[A-Z0-9]{8}$/);
      const stored = await db.query<{ email: string; status: string }>('SELECT email, status FROM customer_enquiries WHERE reference = $1', [reference]);
      assert.equal(stored.rows[0].email, 'phase3e6@urj.invalid');
      assert.equal(stored.rows[0].status, 'NEW');
      const outbox = await db.query<{ delivery_status: string; recipient_address: string }>(
        'SELECT delivery_status, recipient_address FROM notification_outbox WHERE event_reference = $1 ORDER BY id',
        [reference]
      );
      assert.equal(outbox.rows[0].delivery_status, 'NOT_CONFIGURED');
      assert.equal(outbox.rows[0].recipient_address, 'phase3e6@urj.invalid');
    });

    await check('invalid, oversized, and honeypot submissions are rejected', async () => {
      assert.equal((await publicBrowser.call('POST', '/store/enquiries', {
        name: '', email: 'not-an-email', category: 'Unknown', message: 'short'
      })).status, 400);
      assert.equal((await publicBrowser.call('POST', '/store/enquiries', {
        name: 'Spam', email: 'spam@urj.invalid', category: 'Store', message: 'A valid length test message', website: 'bot'
      })).status, 400);
      assert.equal((await publicBrowser.call('POST', '/store/enquiries', {
        name: 'Oversized', email: 'large@urj.invalid', category: 'Store', message: 'x'.repeat(4001)
      })).status, 400);
    });

    await check('public spam limit rejects excessive submissions', async () => {
      let finalStatus = 201;
      for (let i = 0; i < 6; i++) {
        const res = await publicBrowser.call('POST', '/store/enquiries', {
          name: `Spam Rate ${i}`,
          email: `spam${i}@urj.invalid`,
          category: 'General inquiry',
          message: `Rate-limit test submission number ${i + 1}.`
        });
        finalStatus = res.status;
      }
      assert.equal(finalStatus, 429);
    });

    await check('public cannot list or read internal enquiries', async () => {
      assert.equal((await publicBrowser.call('GET', '/store/enquiries')).status, 404);
      assert.equal((await publicBrowser.call('GET', '/admin/enquiries')).status, 401);
    });

    const superBrowser = new Browser();
    assert.equal((await superBrowser.call('POST', '/admin/auth/login', { email: superEmail, password: superPassword })).status, 200);

    const adminCreate = await superBrowser.call('POST', '/admin/users', {
      email: adminEmail,
      fullName: 'Enquiry Reader',
      role: 'admin',
      password: adminPassword
    });
    assert.equal(adminCreate.status, 201);
    const ordinary = new Browser();
    assert.equal((await ordinary.call('POST', '/admin/auth/login', { email: adminEmail, password: adminPassword })).status, 200);

    let enquiryId = '';
    await check('ordinary admin receives read-only restriction; super_admin can manage', async () => {
      const list = await ordinary.call('GET', '/admin/enquiries');
      assert.equal(list.status, 200);
      enquiryId = list.data[0].id;
      assert.equal((await ordinary.call('PATCH', `/admin/enquiries/${enquiryId}`, {
        status: 'IN_PROGRESS',
        internalNotes: 'Ordinary attempt'
      })).status, 403);

      const updated = await superBrowser.call('PATCH', `/admin/enquiries/${enquiryId}`, {
        status: 'IN_PROGRESS',
        internalNotes: 'Internal Phase 3E6 note'
      });
      assert.equal(updated.status, 200);
      assert.equal(updated.data.enquiry.status, 'IN_PROGRESS');
      assert.equal(updated.data.enquiry.internalNotes, 'Internal Phase 3E6 note');
      assert.equal(updated.data.enquiry.history[0].status, 'IN_PROGRESS');
    });

    await check('admin detail and outbox visibility keep internal notes private from public routes', async () => {
      const detail = await superBrowser.call('GET', `/admin/enquiries/${enquiryId}`);
      assert.equal(detail.status, 200);
      assert.equal(detail.data.internalNotes, 'Internal Phase 3E6 note');
      assert.equal(detail.data.outbox[0].deliveryStatus, 'NOT_CONFIGURED');
      assert.equal((await publicBrowser.call('GET', `/admin/enquiries/${enquiryId}`)).status, 401);
    });

    await check('resolved status and audit events are persisted', async () => {
      const resolved = await superBrowser.call('PATCH', `/admin/enquiries/${enquiryId}`, { status: 'RESOLVED' });
      assert.equal(resolved.status, 200);
      assert.equal(resolved.data.enquiry.status, 'RESOLVED');
      assert.equal(resolved.data.enquiry.history.length, 2);
      const audit = await db.query<{ action: string }>(
        `SELECT action FROM admin_audit_logs WHERE action = 'enquiry.updated' ORDER BY created_at DESC LIMIT 1`
      );
      assert.equal(audit.rows[0]?.action, 'enquiry.updated');
      const sent = await db.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM notification_outbox WHERE delivery_status = 'SENT'`
      );
      assert.equal(sent.rows[0].n, 0);
    });

    console.log(`Enquiries & notifications: ${passed} checks passed`);
  } finally {
    server.kill('SIGTERM');
    await db.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
