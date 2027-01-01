/*
 * Admin integration test — real HTTP + real CLI provisioning against a disposable *_test PostgreSQL DB.
 *
 *   TEST_DATABASE_URL=postgresql://…/uniquerosejay_test npm run test:admin -w apps/server
 *
 * DESTRUCTIVE for admin tables in the target *_test database ONLY (truncates admin_audit_logs,
 * admin_sessions, admin_users before running). Refuses to run against non-*_test or protected DBs.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { runScript as runScriptWith } from './support.js';

const TEST_DB = process.env.TEST_DATABASE_URL;
if (!TEST_DB) {
  console.error('Set TEST_DATABASE_URL to a disposable database. Refusing to run.');
  process.exit(1);
}

let testDatabase: URL;
try {
  testDatabase = new URL(TEST_DB);
} catch {
  console.error('TEST_DATABASE_URL must be a PostgreSQL connection URL. Refusing to run.');
  process.exit(1);
}
if (!['postgres:', 'postgresql:'].includes(testDatabase.protocol)) {
  console.error('TEST_DATABASE_URL must use PostgreSQL. Refusing to run.');
  process.exit(1);
}

const testDatabaseName = testDatabase.pathname.replace(/^\/+/, '').toLowerCase();
const protectedDatabases = new Set(['postgres', 'template0', 'template1', 'uniquerosejay']);
if (!testDatabaseName.endsWith('_test') || protectedDatabases.has(testDatabaseName)) {
  console.error('TEST_DATABASE_URL must target a dedicated *_test database, never a protected database.');
  process.exit(1);
}

if (process.env.DATABASE_URL) {
  try {
    const appDatabase = new URL(process.env.DATABASE_URL);
    const sameDatabase =
      appDatabase.hostname.toLowerCase() === testDatabase.hostname.toLowerCase() &&
      (appDatabase.port || '5432') === (testDatabase.port || '5432') &&
      appDatabase.pathname.replace(/^\/+/, '').toLowerCase() === testDatabaseName;
    if (sameDatabase) {
      console.error('TEST_DATABASE_URL must not target the application database. Refusing to run.');
      process.exit(1);
    }
  } catch {
    console.error('DATABASE_URL is invalid. Refusing to run integration tests.');
    process.exit(1);
  }
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = 4900 + Math.floor(Math.random() * 100);
const BASE = `http://127.0.0.1:${PORT}/api/admin`;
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

const runScript = (script: string, args: string[] = [], extraEnv: Record<string, string> = {}) =>
  runScriptWith({ ...env, ...extraEnv }, script, args);

class Browser {
  cookies = new Map<string, string>();
  async call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await fetch(BASE + path, {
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
      const index = pair.indexOf('=');
      const key = pair.slice(0, index);
      const val = pair.slice(index + 1);
      if (val === '') this.cookies.delete(key);
      else this.cookies.set(key, val);
    }
    const json = (await res.json()) as any;
    return { status: res.status, json, data: json.data, setCookies: res.headers.getSetCookie() };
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
    process.exitCode = 1; // lets the finally block print the server log
    throw error;
  }
}

async function waitForServer(timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/api/health`);
      await r.arrayBuffer(); // drain so the pooled connection is released cleanly
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Test server did not start in time.');
}

async function main() {
  // Apply migrations first.
  const migrateResult = await runScript('src/db/migrate.ts');
  if (migrateResult.status !== 0) {
    throw new Error(`Migration failed: ${migrateResult.stderr || migrateResult.stdout}`);
  }

  const db = new pg.Client({ connectionString: TEST_DB });
  await db.connect();

  // Isolate admin tables only — never touch Store tables or non-test DBs.
  await db.query('TRUNCATE admin_audit_logs, admin_sessions, admin_users RESTART IDENTITY CASCADE');

  const superEmail = 'super.admin@urj-test.invalid';
  const superPassword = `Sup3r-${randomBytes(8).toString('hex')}!`;
  const staffEmail = 'staff.admin@urj-test.invalid';
  const staffPassword = `St4ff-${randomBytes(8).toString('hex')}!`;

  let serverLog = '';
  const server = spawn(process.execPath, [tsxCli, 'src/index.ts'], {
    cwd: root,
    env,
    stdio: ['ignore', 'pipe', 'pipe']
  });
  server.stdout.on('data', (chunk) => (serverLog += chunk.toString()));
  server.stderr.on('data', (chunk) => (serverLog += chunk.toString()));

  try {
    await waitForServer();

    console.log('Provisioning CLI');
    await check('rejects --password CLI argument', async () => {
      const r = await runScript('src/admin/provision.ts', ['--email', superEmail, '--name', 'Test Super', '--password', 'Nope12345678', '--confirm']);
      assert.notEqual(r.status, 0);
      assert.match(r.stderr, /CLI arguments/i);
    });
    await check('requires --confirm for non-interactive provisioning', async () => {
      const r = await runScript('src/admin/provision.ts', ['--email', superEmail, '--name', 'Test Super'], {
        ADMIN_PROVISION_PASSWORD: superPassword
      });
      assert.notEqual(r.status, 0);
      assert.match(r.stderr, /--confirm/i);
    });
    await check('rejects weak passwords', async () => {
      const r = await runScript('src/admin/provision.ts', ['--email', superEmail, '--name', 'Test Super', '--confirm'], {
        ADMIN_PROVISION_PASSWORD: 'weak'
      });
      assert.notEqual(r.status, 0);
      assert.match(r.stderr, /12 characters/i);
    });
    await check('first admin is forced to super_admin and password is scrypt-hashed', async () => {
      const r = await runScript(
        'src/admin/provision.ts',
        ['--email', superEmail, '--name', 'Test Super', '--role', 'admin', '--confirm'],
        { ADMIN_PROVISION_PASSWORD: superPassword }
      );
      assert.equal(r.status, 0, r.stderr || r.stdout);
      assert.ok(!r.stdout.includes(superPassword), 'Password must never appear in stdout');
      const { rows } = await db.query('SELECT email, role, status, password_hash FROM admin_users WHERE lower(email) = $1', [superEmail]);
      assert.equal(rows.length, 1);
      assert.equal(rows[0].role, 'super_admin');
      assert.equal(rows[0].status, 'active');
      assert.match(rows[0].password_hash, /^\$scrypt\$N=\d+,r=\d+,p=\d+\$/);
      assert.notEqual(rows[0].password_hash, superPassword);
    });
    await check('duplicate administrator email is rejected (case-insensitive)', async () => {
      const r = await runScript(
        'src/admin/provision.ts',
        ['--email', superEmail.toUpperCase(), '--name', 'Duplicate', '--confirm'],
        { ADMIN_PROVISION_PASSWORD: superPassword }
      );
      assert.notEqual(r.status, 0);
      assert.match(r.stderr, /already exists/i);
    });

    console.log('Authentication & authorization');
    const guest = new Browser();
    const superBrowser = new Browser();
    const staffBrowser = new Browser();

    await check('unauthenticated requests to protected admin routes return 401', async () => {
      for (const path of ['/auth/me', '/overview', '/store/summary', '/users', '/audit-logs']) {
        assert.equal((await guest.call('GET', path)).status, 401, `${path} should require auth`);
      }
    });
    await check('invalid login is rejected with 401 and audited', async () => {
      const wrongPw = await guest.call('POST', '/auth/login', { email: superEmail, password: 'WrongPassword123' });
      assert.equal(wrongPw.status, 401);
      const unknownEmail = await guest.call('POST', '/auth/login', { email: 'nobody@urj-test.invalid', password: 'WrongPassword123' });
      assert.equal(unknownEmail.status, 401);
      const { rows } = await db.query(`SELECT count(*)::int AS n FROM admin_audit_logs WHERE action = 'admin.login.failed'`);
      assert.equal(rows[0].n, 2);
    });
    await check('login rejects disallowed Origin header (CSRF guard)', async () => {
      const res = await guest.call(
        'POST',
        '/auth/login',
        { email: superEmail, password: superPassword },
        { origin: 'https://evil.example' }
      );
      assert.equal(res.status, 403);
    });
    let superId = '';
    await check('valid super_admin login sets HttpOnly SameSite=Lax cookie and never leaks secrets', async () => {
      const res = await superBrowser.call('POST', '/auth/login', { email: superEmail, password: superPassword });
      assert.equal(res.status, 200, JSON.stringify(res.json));
      assert.equal(res.data.admin.role, 'super_admin');
      assert.equal(res.data.admin.password_hash, undefined);
      assert.equal(res.data.admin.passwordHash, undefined);
      assert.equal(res.data.token, undefined);
      superId = res.data.admin.id;
      const cookie = res.setCookies.find((c) => c.startsWith('urj_admin_session='));
      assert.ok(cookie && /HttpOnly/i.test(cookie) && /SameSite=Lax/i.test(cookie));
    });
    await check('super_admin can read overview (with audit access) and store summary', async () => {
      const me = await superBrowser.call('GET', '/auth/me');
      assert.equal(me.status, 200);
      assert.equal(me.data.admin.email, superEmail);

      const ov = await superBrowser.call('GET', '/overview');
      assert.equal(ov.status, 200);
      assert.equal(ov.data.auditAccess, true);
      assert.ok(typeof ov.data.store.products.published === 'number');
      assert.ok(Array.isArray(ov.data.divisions));
      assert.equal(ov.data.divisions.find((d: any) => d.key === 'hotels').operationalStatus, 'showcase_only');

      const st = await superBrowser.call('GET', '/store/summary');
      assert.equal(st.status, 200);
      assert.ok(Array.isArray(st.data.products));
    });
    let staffId = '';
    await check('super_admin can create an admin user and duplicate email is 409', async () => {
      const created = await superBrowser.call('POST', '/users', {
        email: staffEmail,
        fullName: 'Staff Operator',
        password: staffPassword,
        role: 'admin'
      });
      assert.equal(created.status, 201, JSON.stringify(created.json));
      assert.equal(created.data.role, 'admin');
      staffId = created.data.id;

      const dup = await superBrowser.call('POST', '/users', {
        email: staffEmail,
        fullName: 'Staff Duplicate',
        password: staffPassword,
        role: 'admin'
      });
      assert.equal(dup.status, 409);
    });
    await check('admin role accesses overview/store but is denied users & audit logs (403)', async () => {
      const login = await staffBrowser.call('POST', '/auth/login', { email: staffEmail, password: staffPassword });
      assert.equal(login.status, 200);
      assert.equal(login.data.admin.role, 'admin');

      const ov = await staffBrowser.call('GET', '/overview');
      assert.equal(ov.status, 200);
      assert.equal(ov.data.auditAccess, false);
      assert.deepEqual(ov.data.recentAudit, []);

      assert.equal((await staffBrowser.call('GET', '/store/summary')).status, 200);
      assert.equal((await staffBrowser.call('GET', '/users')).status, 403);
      assert.equal((await staffBrowser.call('GET', '/audit-logs')).status, 403);
      assert.equal((await staffBrowser.call('POST', '/users', { email: 'x@urj-test.invalid', fullName: 'X Y', password: staffPassword, role: 'admin' })).status, 403);
      assert.equal((await staffBrowser.call('PATCH', `/users/${superId}`, { status: 'inactive' })).status, 403);
    });
    await check('self-demotion and self-deactivation are blocked', async () => {
      assert.equal((await superBrowser.call('PATCH', `/users/${superId}`, { role: 'admin' })).status, 400);
      assert.equal((await superBrowser.call('PATCH', `/users/${superId}`, { status: 'inactive' })).status, 400);
    });
    await check('deactivating an admin immediately revokes sessions and blocks login', async () => {
      const patch = await superBrowser.call('PATCH', `/users/${staffId}`, { status: 'inactive' });
      assert.equal(patch.status, 200);
      assert.equal(patch.data.status, 'inactive');

      assert.equal((await staffBrowser.call('GET', '/auth/me')).status, 401);
      assert.equal((await guest.call('POST', '/auth/login', { email: staffEmail, password: staffPassword })).status, 401);
    });
    await check('logout revokes the session in PostgreSQL so the old cookie cannot be reused', async () => {
      const oldCookie = [...superBrowser.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
      const out = await superBrowser.call('POST', '/auth/logout');
      assert.equal(out.status, 200);
      assert.equal((await superBrowser.call('GET', '/auth/me')).status, 401);

      const replay = await new Browser().call('GET', '/auth/me', undefined, { cookie: oldCookie });
      assert.equal(replay.status, 401);
    });
    await check('audit logs never contain password values', async () => {
      const { rows } = await db.query('SELECT metadata::text AS meta, actor_label FROM admin_audit_logs');
      assert.ok(rows.length >= 6);
      for (const row of rows) {
        assert.ok(!row.meta.includes(superPassword), 'Audit log leaked superPassword');
        assert.ok(!row.meta.includes(staffPassword), 'Audit log leaked staffPassword');
      }
    });
  } finally {
    if (server.exitCode === null && server.signalCode === null) {
      await new Promise<void>((resolve) => {
        server.once('close', () => resolve());
        if (!server.kill()) resolve();
      });
    }
    await db.end();
    if (process.exitCode) console.error(`--- server log (exit ${server.exitCode ?? server.signalCode ?? 'running'}) ---\n${serverLog.slice(-3000)}`);
  }

  console.log(`\n${passed} admin checks passed.`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
