/*
 * Resetting a forgotten administrator password by email, over real HTTP with a local stand-in for Resend.
 *
 *   TEST_DATABASE_URL=postgresql://…/uniquerosejay_test npm run test:password-reset -w apps/server
 *
 * DESTRUCTIVE for the admin tables of the target *_test database only.
 */
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { hashPassword } from '../admin/passwords.js';
import { FAKE_RESEND_KEY, startFakeResend } from './fakeResend.js';
import { Browser, createChecks, requireTestDatabase, runScript, startServer } from './support.js';

const TEST_DB = requireTestDatabase();
const PORT = 6300 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT}/api/admin`;
const ORIGIN = 'http://localhost:3010';
const { check, passed } = createChecks();
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Every password and token used, so the last check can prove none was stored or logged. */
const secrets: string[] = [];
const newPassword = () => {
  const value = `Rs9-${randomBytes(9).toString('hex')}!Q`;
  secrets.push(value);
  return value;
};

async function main() {
  const resend = await startFakeResend();
  const env: NodeJS.ProcessEnv = {
    ...process.env, MEDIA_PROVIDER: 'local', DATABASE_URL: TEST_DB, PORT: String(PORT), NODE_ENV: 'test', CORS_ORIGINS: ORIGIN,
    RESEND_API_KEY: FAKE_RESEND_KEY, RESEND_TEST_ORIGIN: resend.origin, EMAIL_FROM: 'Unique RoseJay <orders@mail.example.com>'
  };
  const migrated = await runScript(env, 'src/db/migrate.ts');
  assert.equal(migrated.status, 0, migrated.stderr || migrated.stdout);
  const db = new pg.Client({ connectionString: TEST_DB });
  await db.connect();
  await db.query('TRUNCATE admin_audit_logs, admin_sessions, admin_users RESTART IDENTITY CASCADE');

  const add = async (name: string, role = 'admin', status = 'active') => {
    const person = { email: `${name}@urj-reset.invalid`, password: newPassword(), id: '' };
    person.id = (
      await db.query<{ id: string }>(`INSERT INTO admin_users (email, full_name, password_hash, role, status) VALUES ($1, 'Reset Test', $2, $3, $4) RETURNING id`, [
        person.email, await hashPassword(person.password), role, status
      ])
    ).rows[0].id;
    return person;
  };
  type Person = Awaited<ReturnType<typeof add>>;
  const boss = await add('boss', 'super_admin');

  const server = await startServer(env, PORT);
  try {
    const login = async (person: Person, password = person.password) => {
      const browser = new Browser(BASE);
      return { browser, status: (await browser.call('POST', '/auth/login', { email: person.email, password })).status };
    };
    const ask = (email: string, headers = {}) => new Browser(BASE).call('POST', '/auth/forgot-password', { email }, headers);
    const use = (token: string, password: string, confirmPassword = password, headers = {}) =>
      new Browser(BASE).call('POST', '/auth/reset-password', { token, newPassword: password, confirmPassword }, headers);
    const mail = (person: Person) => resend.inbox.filter((email) => email.to[0] === person.email);
    const links = (person: Person) => mail(person).filter((email) => /^Reset/.test(email.subject));
    const waitFor = async (what: string, ready: () => boolean | Promise<boolean>) => {
      for (let n = 0; n < 100; n += 1) {
        if (await ready()) return;
        await sleep(100);
      }
      assert.fail(`timed out waiting for ${what}`);
    };
    const requests = async (person: Person) =>
      (await db.query(`SELECT metadata->>'outcome' AS outcome FROM admin_audit_logs WHERE action = 'admin.password.reset_requested' AND entity_id = $1 ORDER BY id`, [person.id])).rows.map((row) => row.outcome);
    /** Asks for a link and returns its token. */
    const getToken = async (person: Person) => {
      const before = links(person).length;
      assert.equal((await ask(person.email)).status, 202);
      await waitFor('the email', () => links(person).length > before);
      const token = /\/admin\/reset-password#([\w-]{43})(?![\w-])/.exec(links(person).at(-1)!.text)![1];
      secrets.push(token);
      return token;
    };
    const refused = (res: Awaited<ReturnType<typeof use>>) => {
      assert.equal(res.status, 400, JSON.stringify(res.json));
      assert.equal(res.json.error.code, 'RESET_LINK_INVALID');
    };

    console.log('Asking for a link');
    await check('the answer is the same for known, unknown and inactive accounts, and only the active one is emailed', async () => {
      const [known, inactive] = [await add('known'), await add('inactive', 'admin', 'inactive')];
      const answers = [await ask(known.email.toUpperCase()), await ask('nobody@urj-reset.invalid'), await ask(inactive.email)];
      for (const answer of answers) assert.deepEqual([answer.status, answer.json], [202, { data: { accepted: true } }]);
      await waitFor('both records', async () => (await requests(known)).length === 1 && (await requests(inactive)).length === 1);
      assert.deepEqual(await requests(known), ['email_sent']);
      assert.deepEqual(await requests(inactive), ['account_inactive']);
      assert.deepEqual(resend.inbox.map((email) => email.to[0]), [known.email]);
      assert.equal((await login(known)).status, 200, 'asking changes nothing');
    });
    await check('the link uses the website address, whatever Host the request claims', async () => {
      const person = await add('host');
      assert.equal((await ask(person.email, { 'x-forwarded-host': 'evil.example', 'x-forwarded-proto': 'https' })).status, 202);
      await waitFor('the email', () => links(person).length === 1);
      const [email] = links(person);
      assert.ok(email.text.includes(`${ORIGIN}/admin/reset-password#`) && email.html.includes(`${ORIGIN}/admin/reset-password#`));
      assert.ok(!JSON.stringify(email).includes('evil'));
    });
    await check('invalid addresses and other websites are refused', async () => {
      assert.equal((await ask('not-an-address')).status, 400);
      assert.equal((await ask(boss.email, { origin: 'https://evil.example' })).status, 403);
      assert.equal((await use('x', newPassword(), undefined, { origin: 'https://evil.example' })).status, 403);
    });
    await check('an account gets at most three links an hour, and a visitor five requests in 15 minutes', async () => {
      const person = await add('limited');
      await Promise.all(Array.from({ length: 5 }, () => ask(person.email)));
      await waitFor('every request', async () => (await requests(person)).length === 5);
      assert.equal(links(person).length, 3);
      assert.equal((await requests(person)).filter((outcome) => outcome === 'too_many_requests').length, 2);
      const visitor = new Browser(BASE);
      const statuses: number[] = [];
      for (let n = 0; n < 6; n += 1) statuses.push((await visitor.call('POST', '/auth/forgot-password', { email: 'nobody@urj-reset.invalid' })).status);
      assert.deepEqual(statuses, [202, 202, 202, 202, 202, 429]);
    });

    console.log('Using a link');
    await check('sets the password, signs the account out everywhere, sends a notice and is audited', async () => {
      const person = await add('resetter');
      const session = (await login(person)).browser;
      const old = person.password;
      const token = await getToken(person);
      person.password = newPassword();
      const res = await session.call('POST', '/auth/reset-password', { token, newPassword: person.password, confirmPassword: person.password });
      assert.deepEqual([res.status, res.data], [200, { changed: true }]);
      assert.equal(session.cookies.size, 0, 'it signs nobody in and clears the old cookie');
      assert.equal((await db.query('SELECT count(*)::int AS n FROM admin_sessions WHERE admin_id = $1 AND revoked_at IS NULL', [person.id])).rows[0].n, 0);
      assert.equal((await login(person, old)).status, 401);
      assert.equal((await login(person)).status, 200);
      await waitFor('the notice', () => mail(person).some((email) => /was changed/.test(email.subject)));
      const { rows } = await db.query(`SELECT actor_admin_id, metadata FROM admin_audit_logs WHERE action = 'admin.password.reset_by_email'`);
      assert.deepEqual(rows, [{ actor_admin_id: person.id, metadata: { sessionsRevoked: 1 } }]);
      refused(await use(token, newPassword()));
      assert.equal((await login(person)).status, 200, 'a second use changed nothing');
    });
    await check('weak or different passwords are refused and leave the link usable', async () => {
      const person = await add('weak');
      const token = await getToken(person);
      assert.match(JSON.stringify((await use(token, 'Short1')).json), /12 characters/);
      assert.match(JSON.stringify((await use(token, newPassword(), newPassword())).json), /do not match/);
      assert.equal((await use(token, newPassword())).status, 200);
    });
    await check('two simultaneous uses of one link change the password once', async () => {
      const person = await add('race');
      const token = await getToken(person);
      const options = [newPassword(), newPassword()];
      const results = await Promise.all(options.map((password) => use(token, password)));
      assert.deepEqual(results.map((res) => res.status).sort(), [200, 400]);
      assert.equal((await login(person, options[results.findIndex((res) => res.status === 200)])).status, 200);
    });
    await check('made-up and expired links, and links of deactivated accounts, are refused', async () => {
      const person = await add('expired');
      for (const token of ['', 'x', randomBytes(32).toString('base64url')]) refused(await use(token, newPassword()));
      const token = await getToken(person);
      await db.query(`UPDATE admin_users SET status = 'suspended' WHERE id = $1`, [person.id]);
      refused(await use(token, newPassword()));
      await db.query(`UPDATE admin_users SET status = 'active' WHERE id = $1`, [person.id]);
      const { rows } = await db.query('SELECT extract(epoch FROM expires_at - created_at)::int AS seconds FROM admin_password_resets WHERE admin_id = $1', [person.id]);
      assert.ok(Math.abs(rows[0].seconds - 1800) <= 1);
      await db.query(`UPDATE admin_password_resets SET created_at = clock_timestamp(), expires_at = clock_timestamp() + interval '1 millisecond' WHERE admin_id = $1`, [person.id]);
      await sleep(20);
      refused(await use(token, newPassword()));
      assert.equal((await login(person)).status, 200);
    });
    await check('every kind of password change ends the links sent before it', async () => {
      const person = await add('changer');
      const [first, second] = [await getToken(person), await getToken(person)];
      const old = person.password;
      person.password = newPassword();
      assert.equal((await use(first, person.password)).status, 200, 'an earlier link still works until one is used');
      refused(await use(second, newPassword()));
      const third = await getToken(person);
      const next = newPassword();
      const { browser } = await login(person);
      assert.equal((await browser.call('POST', '/auth/password', { currentPassword: person.password, newPassword: next, confirmPassword: next })).status, 200);
      refused(await use(third, old));

      const other = await add('reset-by-boss');
      const token = await getToken(other);
      const given = newPassword();
      const admin = (await login(boss)).browser;
      assert.equal((await admin.call('POST', `/users/${other.id}/password`, { currentPassword: boss.password, newPassword: given, confirmPassword: given })).status, 200);
      refused(await use(token, newPassword()));
    });
    await check('guessing links is limited per visitor', async () => {
      const visitor = new Browser(BASE);
      const body = { token: 'guess', newPassword: 'Guess-Password-1', confirmPassword: 'Guess-Password-1' };
      const statuses: number[] = [];
      for (let n = 0; n < 13; n += 1) statuses.push((await visitor.call('POST', '/auth/reset-password', body)).status);
      assert.deepEqual(statuses, [...Array(12).fill(400), 429]);
    });

    console.log('When email does not work');
    await check('a brief outage is retried, and a refused email is recorded', async () => {
      const [brief, never] = [await add('brief'), await add('never')];
      resend.state.refuse = { status: 500, name: 'internal_server_error' };
      const before = resend.state.requests;
      await ask(brief.email);
      await waitFor('the first attempt', () => resend.state.requests > before);
      resend.state.refuse = null;
      await waitFor('the retry', () => links(brief).length === 1);
      resend.state.refuse = { status: 422, name: 'validation_error' };
      await ask(never.email);
      await waitFor('the record', async () => (await requests(never)).length === 1);
      resend.state.refuse = null;
      assert.deepEqual(await requests(never), ['email_failed']);
    });
    await check('without an email service everybody is told to ask a super administrator', async () => {
      const port = PORT + 100;
      const quiet = await startServer({ ...env, PORT: String(port), RESEND_API_KEY: '' }, port);
      try {
        for (const email of [boss.email, 'nobody@urj-reset.invalid']) {
          const res = await new Browser(`http://127.0.0.1:${port}/api/admin`).call('POST', '/auth/forgot-password', { email });
          assert.deepEqual([res.status, res.json.error.code], [503, 'EMAIL_NOT_CONFIGURED']);
        }
      } finally {
        await quiet.stop();
      }
    });

    console.log('Secrets');
    await check('no password, link or hash reaches the audit log or the server log, and only hashes are stored', async () => {
      const { rows } = await db.query(
        `SELECT row_to_json(l)::text AS entry FROM admin_audit_logs l UNION ALL SELECT row_to_json(r)::text FROM admin_password_resets r UNION ALL SELECT row_to_json(n)::text FROM notification_outbox n`
      );
      const everything = rows.map((row) => row.entry).join('\n') + server.log();
      for (const secret of secrets) assert.ok(!everything.includes(secret), 'a secret was recorded');
      assert.ok(!everything.includes('$scrypt$'));
    });
    await check('the clean-up command removes only links that expired over a week ago', async () => {
      await db.query(`UPDATE admin_password_resets SET created_at = now() - interval '9 days', expires_at = now() - interval '8 days' WHERE id = (SELECT id FROM admin_password_resets LIMIT 1)`);
      const count = async () => (await db.query('SELECT count(*)::int AS n FROM admin_password_resets')).rows[0].n as number;
      const before = await count();
      const run = await runScript(env, 'src/db/cleanup.ts', ['--apply']);
      assert.equal(run.status, 0, run.stderr);
      assert.equal(await count(), before - 1);
    });
  } finally {
    await server.stop();
    await resend.stop();
    await db.query('TRUNCATE admin_audit_logs, admin_sessions, admin_users RESTART IDENTITY CASCADE').catch(() => undefined);
    await db.end();
    if (process.exitCode) console.error(server.log().slice(-2000));
  }
  console.log(`\n${passed()} password reset checks passed.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1); // an open database connection must not keep a failed run alive
});
