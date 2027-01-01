/*
 * Administrator password change, super_admin reset and server-side recovery (Phase 3E).
 *
 *   TEST_DATABASE_URL=postgresql://…/uniquerosejay_test npm run test:password -w apps/server
 *
 * DESTRUCTIVE for the admin tables of the target *_test database only.
 */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import { hashPassword } from '../admin/passwords.js';
import { Browser, createChecks, requireTestDatabase, runScript, startServer } from './support.js';

const TEST_DB = requireTestDatabase();
const PORT = 5200 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT}/api/admin`;
const env: NodeJS.ProcessEnv = {
  ...process.env,
  MEDIA_PROVIDER: 'local',
  DATABASE_URL: TEST_DB,
  PORT: String(PORT),
  NODE_ENV: 'test',
  CORS_ORIGINS: 'http://localhost:3010'
};
const { check, passed } = createChecks();

/** Every password used here, so the last checks can prove none was ever stored or logged. */
const secrets: string[] = [];
const newPassword = () => {
  const value = `Pw7-${randomBytes(9).toString('hex')}!Q`;
  secrets.push(value);
  return value;
};

async function main() {
  const migrated = await runScript(env, 'src/db/migrate.ts');
  assert.equal(migrated.status, 0, migrated.stderr || migrated.stdout);

  const db = new pg.Client({ connectionString: TEST_DB });
  await db.connect();
  await db.query('TRUNCATE admin_audit_logs, admin_sessions, admin_users RESTART IDENTITY CASCADE');

  const people = {
    superA: { email: 'pw.super.a@urj-pw.invalid', role: 'super_admin', password: newPassword(), id: '' },
    superB: { email: 'pw.super.b@urj-pw.invalid', role: 'super_admin', password: newPassword(), id: '' },
    staff: { email: 'pw.staff@urj-pw.invalid', role: 'admin', password: newPassword(), id: '' },
    other: { email: 'pw.other@urj-pw.invalid', role: 'admin', password: newPassword(), id: '' }
  };
  type Person = (typeof people)['staff'];
  for (const person of Object.values(people)) {
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO admin_users (email, full_name, password_hash, role) VALUES ($1, 'Password Test', $2, $3) RETURNING id`,
      [person.email, await hashPassword(person.password), person.role]
    );
    person.id = rows[0].id;
  }
  const { superA, superB, staff, other } = people;

  const server = await startServer(env, PORT);
  try {
    const login = async (person: Person, password = person.password) => {
      const browser = new Browser(BASE);
      return { browser, status: (await browser.call('POST', '/auth/login', { email: person.email, password })).status };
    };
    const signIn = async (person: Person) => {
      const { browser, status } = await login(person);
      assert.equal(status, 200);
      return browser;
    };
    const activeSessions = async (id: string) =>
      (await db.query(`SELECT count(*)::int AS n FROM admin_sessions WHERE admin_id = $1 AND revoked_at IS NULL`, [id])).rows[0].n as number;
    const storedHash = async (id: string) =>
      (await db.query('SELECT password_hash FROM admin_users WHERE id = $1', [id])).rows[0].password_hash as string;
    const audits = async (action: string) =>
      (await db.query('SELECT actor_admin_id, actor_label, entity_id, metadata FROM admin_audit_logs WHERE action = $1 ORDER BY id', [action])).rows;
    const body = (currentPassword: string, next: string, confirmPassword = next) => ({ currentPassword, newPassword: next, confirmPassword });

    console.log('Changing your own password');
    await check('requires a signed-in administrator and an allowed origin', async () => {
      const next = newPassword();
      assert.equal((await new Browser(BASE).call('POST', '/auth/password', body(staff.password, next))).status, 401);
      const browser = await signIn(staff);
      assert.equal((await browser.call('POST', '/auth/password', body(staff.password, next), { origin: 'https://evil.example' })).status, 403);
      assert.equal((await login(staff)).status, 200, 'the password did not change');
    });
    await check('an incorrect current password is refused, audited, and keeps the session', async () => {
      const browser = await signIn(staff);
      const before = await storedHash(staff.id);
      const res = await browser.call('POST', '/auth/password', body('Wrong-Password-1', newPassword()));
      assert.equal(res.status, 400);
      assert.equal(res.json.error.code, 'CURRENT_PASSWORD_INCORRECT');
      assert.equal(await storedHash(staff.id), before);
      assert.equal((await browser.call('GET', '/auth/me')).status, 200);
      const [entry] = await audits('admin.password.change_failed');
      assert.equal(entry.actor_admin_id, staff.id);
      assert.deepEqual(entry.metadata, { reason: 'incorrect_current' });
    });
    await check('weak, mismatched, missing and unchanged passwords are refused with a clear reason', async () => {
      const browser = await signIn(staff);
      const strong = newPassword();
      const cases: [unknown, RegExp][] = [
        [body(staff.password, 'Short1'), /12 characters/],
        [body(staff.password, 'alllowercase123'), /uppercase/],
        [body(staff.password, `Aa1${'x'.repeat(130)}`), /128 characters/],
        [body(staff.password, strong, `${strong}x`), /do not match/],
        [{ newPassword: strong, confirmPassword: strong }, /Enter your current password/],
        [body(staff.password, staff.password), /different/]
      ];
      for (const [payload, message] of cases) {
        const res = await browser.call('POST', '/auth/password', payload);
        assert.equal(res.status, 400);
        assert.match(JSON.stringify(res.json), message);
      }
      assert.equal((await login(staff)).status, 200, 'the password did not change');
    });
    await check('a successful change works for a read-only admin and signs out every session', async () => {
      const first = await signIn(staff);
      const second = await signIn(staff);
      const replayCookie = first.cookieHeader();
      const oldPassword = staff.password;
      const changedAt = (await db.query('SELECT password_changed_at AS at FROM admin_users WHERE id = $1', [staff.id])).rows[0].at as Date;
      staff.password = newPassword();

      const res = await first.call('POST', '/auth/password', body(oldPassword, staff.password));
      assert.equal(res.status, 200, JSON.stringify(res.json));
      assert.equal(first.cookies.size, 0, 'the session cookie is cleared');
      assert.equal(await activeSessions(staff.id), 0);
      assert.equal((await second.call('GET', '/auth/me')).status, 401);
      assert.equal((await new Browser(BASE).call('GET', '/auth/me', undefined, { cookie: replayCookie })).status, 401);

      assert.equal((await login(staff, oldPassword)).status, 401);
      assert.equal((await login(staff)).status, 200);
      const row = (await db.query('SELECT password_hash, password_changed_at AS at, role, status FROM admin_users WHERE id = $1', [staff.id])).rows[0];
      assert.match(row.password_hash, /^\$scrypt\$N=16384,r=8,p=1\$/);
      assert.ok(row.at > changedAt);
      assert.deepEqual([row.role, row.status], ['admin', 'active']);
      const entries = await audits('admin.password.changed');
      assert.equal(entries.length, 1);
      assert.equal(entries[0].actor_admin_id, staff.id);
      assert.equal(entries[0].entity_id, staff.id);
    });
    await check('two simultaneous changes cannot both use the same current password', async () => {
      const [first, second] = [await signIn(other), await signIn(other)];
      const [a, b] = [newPassword(), newPassword()];
      const results = await Promise.all([
        first.call('POST', '/auth/password', body(other.password, a)),
        second.call('POST', '/auth/password', body(other.password, b))
      ]);
      // The loser is refused either by the session check (401) or by the password check (400).
      assert.equal(results.filter((r) => r.status === 200).length, 1, JSON.stringify(results.map((r) => r.status)));
      other.password = results[0].status === 200 ? a : b;
      assert.equal((await login(other)).status, 200);
    });
    await check('a sign-in that verified the old password cannot create a session after the change', async () => {
      const oldPassword = other.password;
      other.password = newPassword();
      const hash = await hashPassword(other.password);
      await db.query('UPDATE admin_sessions SET revoked_at = now() WHERE admin_id = $1 AND revoked_at IS NULL', [other.id]);
      await db.query('BEGIN');
      await db.query('UPDATE admin_users SET password_hash = $2 WHERE id = $1', [other.id, hash]);
      const pending = login(other, oldPassword);
      // Wait until the sign-in is blocked on the row lock, i.e. it has already accepted the old password.
      const watcher = new pg.Client({ connectionString: TEST_DB });
      await watcher.connect();
      let blocked = false;
      for (let i = 0; i < 100 && !blocked; i += 1) {
        const { rows } = await watcher.query(
          `SELECT 1 FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND query LIKE 'UPDATE admin_users SET last_login_at%'`
        );
        blocked = rows.length > 0;
        if (!blocked) await new Promise((r) => setTimeout(r, 50));
      }
      await watcher.end();
      await db.query('COMMIT');
      assert.equal((await pending).status, 401);
      assert.ok(blocked, 'the sign-in reached the lock, so the race was really exercised');
      assert.equal(await activeSessions(other.id), 0);
    });

    console.log('Super administrator reset');
    await check('is refused for visitors and for the read-only admin role', async () => {
      const before = await storedHash(other.id);
      assert.equal((await new Browser(BASE).call('POST', `/users/${other.id}/password`, body('x', newPassword()))).status, 401);
      const reader = await signIn(staff);
      for (const target of [other, superA, staff]) {
        assert.equal((await reader.call('POST', `/users/${target.id}/password`, body(staff.password, newPassword()))).status, 403);
      }
      assert.equal(await storedHash(other.id), before);
    });
    await check('needs the super_admin’s own password, a strong new password, and an existing other account', async () => {
      const boss = await signIn(superA);
      const before = await storedHash(other.id);
      const wrong = await boss.call('POST', `/users/${other.id}/password`, body('Wrong-Password-1', newPassword()));
      assert.equal(wrong.status, 400);
      assert.equal(wrong.json.error.code, 'CURRENT_PASSWORD_INCORRECT');
      assert.equal((await boss.call('POST', `/users/${other.id}/password`, body(superA.password, 'weak'))).status, 400);
      assert.equal((await boss.call('POST', `/users/${randomUUID()}/password`, body(superA.password, newPassword()))).status, 404);
      assert.equal((await boss.call('POST', '/users/not-a-uuid/password', body(superA.password, newPassword()))).status, 400);
      assert.equal((await boss.call('POST', `/users/${superA.id}/password`, body(superA.password, newPassword()))).status, 400);
      assert.equal(
        (await boss.call('POST', `/users/${other.id}/password`, body(superA.password, newPassword()), { origin: 'https://evil.example' })).status,
        403
      );
      assert.equal(await storedHash(other.id), before);
      assert.equal((await boss.call('GET', '/auth/me')).status, 200, 'failed resets do not sign the super_admin out');
      const reasons = (await audits('admin.password.reset_failed')).map((entry) => entry.metadata.reason);
      assert.deepEqual(reasons, ['incorrect_current', 'unknown_account', 'own_account']);
    });
    await check('a successful reset signs the target out, keeps the super_admin signed in, and is audited', async () => {
      const boss = await signIn(superA);
      const target = await signIn(other);
      const oldPassword = other.password;
      other.password = newPassword();
      const res = await boss.call('POST', `/users/${other.id}/password`, body(superA.password, other.password));
      assert.equal(res.status, 200, JSON.stringify(res.json));
      assert.deepEqual(Object.keys(res.data).sort(), ['email', 'id', 'sessionsRevoked']);
      assert.equal((await target.call('GET', '/auth/me')).status, 401);
      assert.equal((await boss.call('GET', '/auth/me')).status, 200);
      assert.equal((await login(other, oldPassword)).status, 401);
      assert.equal((await login(other)).status, 200);
      const [entry] = await audits('admin.password.reset');
      assert.equal(entry.actor_admin_id, superA.id);
      assert.equal(entry.entity_id, other.id);
      assert.equal(entry.metadata.targetEmail, other.email);
    });
    await check('password attempts are limited per administrator, whatever address they come from', async () => {
      const attacker = await signIn(superB);
      const statuses: number[] = [];
      for (let i = 0; i < 13; i += 1) {
        const headers = { 'x-forwarded-for': `203.0.113.${i + 1}` };
        statuses.push((await attacker.call('POST', '/auth/password', body(`Wrong-Password-${i}`, 'Another-Password-1'), headers)).status);
      }
      assert.deepEqual(statuses, [...Array(12).fill(400), 429]);
      assert.equal((await attacker.call('POST', `/users/${other.id}/password`, body(superB.password, newPassword()))).status, 429, 'the budget is shared');
    });

    console.log('Super administrator recovery command');
    const recover = (args: string[], input?: string) => runScript(env, 'src/admin/recover.ts', args, { input });
    await check('refuses password flags, unattended use without --confirm, and weak passwords', async () => {
      const before = await storedHash(superA.id);
      const cases: [string[], string | undefined, RegExp][] = [
        [['--email', superA.email, '--password', 'Abcdefgh12345'], undefined, /CLI arguments/],
        [['--email', superA.email, '--password=Abcdefgh12345'], undefined, /CLI arguments/],
        [['--email', superA.email], undefined, /interactive terminal/],
        [['--email', superA.email, '--password-stdin'], newPassword(), /--confirm/],
        [['--email', superA.email, '--password-stdin', '--confirm'], 'weak', /12 characters/]
      ];
      for (const [args, input, message] of cases) {
        const run = await recover(args, input);
        assert.equal(run.status, 1);
        assert.match(run.stderr, message);
      }
      assert.equal(await storedHash(superA.id), before);
    });
    await check('only recovers an existing, active super_admin', async () => {
      const flags = ['--password-stdin', '--confirm'];
      assert.match((await recover(['--email', 'nobody@urj-pw.invalid', ...flags], newPassword())).stderr, /No administrator/);
      assert.match((await recover(['--email', staff.email, ...flags], newPassword())).stderr, /not a super administrator/);
      await db.query(`UPDATE admin_users SET status = 'inactive' WHERE id = $1`, [superB.id]);
      assert.match((await recover(['--email', superB.email, ...flags], newPassword())).stderr, /not active/);
      const { rows } = await db.query('SELECT status FROM admin_users WHERE id = $1', [superB.id]);
      assert.equal(rows[0].status, 'inactive');
      await db.query(`UPDATE admin_users SET status = 'active' WHERE id = $1`, [superB.id]);
      assert.equal((await audits('admin.password.recovered')).length, 0);
    });
    await check('sets the new password, signs the account out, and records a CLI audit entry', async () => {
      const session = await signIn(superA);
      const oldPassword = superA.password;
      superA.password = newPassword();
      const run = await recover(['--email', superA.email.toUpperCase(), '--password-stdin', '--confirm'], `${superA.password}\n`);
      assert.equal(run.status, 0, run.stderr);
      const connectionPassword = decodeURIComponent(new URL(TEST_DB).password);
      for (const secret of [superA.password, await storedHash(superA.id), connectionPassword].filter(Boolean)) {
        assert.ok(!(run.stdout + run.stderr).includes(secret), 'the command must not print secrets');
      }
      assert.equal((await session.call('GET', '/auth/me')).status, 401);
      assert.equal((await login(superA, oldPassword)).status, 401);
      assert.equal((await login(superA)).status, 200);
      const [entry] = await audits('admin.password.recovered');
      assert.equal(entry.actor_admin_id, null);
      assert.equal(entry.actor_label, 'cli:recover-super-admin');
      assert.equal(entry.entity_id, superA.id);
    });
    await check('interactive prompts hide the password and need the email typed to confirm', async () => {
      // A piped stdin that claims to be a terminal: this exercises the prompt code, not a real console.
      const fakeTty = 'data:text/javascript,process.stdin.isTTY=true;process.stdin.setRawMode=()=>process.stdin;';
      const attempt = (password: string, confirmation: string) =>
        runScript(env, 'src/admin/recover.ts', ['--email', superA.email], {
          nodeArgs: ['--import', fakeTty],
          answers: [
            ['New password', password],
            ['Confirm new password', password],
            ['to confirm: ', confirmation]
          ]
        });
      const before = await storedHash(superA.id);
      const declined = await attempt(newPassword(), 'YES');
      assert.equal(declined.status, 1, declined.stdout);
      assert.match(declined.stderr, /Nothing was changed/);
      assert.equal(await storedHash(superA.id), before);

      superA.password = newPassword();
      const accepted = await attempt(superA.password, superA.email);
      assert.equal(accepted.status, 0, accepted.stderr);
      assert.ok(!accepted.stdout.includes(superA.password), 'the password is not echoed');
      assert.equal((await login(superA)).status, 200);
    });

    console.log('Audit integrity');
    await check('no password or hash reaches the audit log, the audit API or the server log', async () => {
      const boss = await signIn(superA);
      const api = await boss.call('GET', '/audit-logs?limit=100');
      assert.equal(api.status, 200);
      assert.equal((await boss.call('GET', '/audit-logs?action=admin.password.reset')).data.length, 1);
      const { rows } = await db.query('SELECT row_to_json(l)::text AS entry FROM admin_audit_logs l');
      const everything = rows.map((row) => row.entry).join('\n') + JSON.stringify(api.json) + server.log();
      for (const secret of secrets) assert.ok(!everything.includes(secret), 'a password was recorded');
      assert.ok(!everything.includes('$scrypt$'), 'a hash was recorded');
    });
  } finally {
    await server.stop();
    await db.query('TRUNCATE admin_audit_logs, admin_sessions, admin_users RESTART IDENTITY CASCADE').catch(() => undefined);
    await db.end();
    if (process.exitCode) console.error(server.log().slice(-2000));
  }
  console.log(`\n${passed()} admin password checks passed.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1); // an open database connection must not keep a failed run alive
});
