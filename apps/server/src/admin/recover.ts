import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';
import pg from 'pg';
import { env } from '../config/env.js';
import { recordAuditLog } from './audit.js';
import { parseCliArgs, promptHidden, readPasswordFromStdin } from './cli.js';
import { replacePasswordHash } from './credentials.js';
import { hashPassword, validatePasswordStrength } from './passwords.js';

/*
 * Break-glass recovery for a locked-out super administrator. Deliberately a server-side command and not
 * an endpoint: whoever runs it must already have shell access and the database credentials.
 *
 * Interactive (recommended; hidden password prompt, then type the email address to confirm):
 *   npm run admin:recover --workspace apps/server -- --email admin@example.com
 *
 * Non-interactive (password on stdin, never as a flag):
 *   ... | npm run admin:recover --workspace apps/server -- --email admin@example.com --password-stdin --confirm
 *
 * It only resets an existing, active super_admin. It never creates, promotes or reactivates an account.
 */

async function ask(question: string) {
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    return (await rl.question(question)).trim();
  } finally {
    rl.close();
  }
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2), 'Use the interactive prompt or --password-stdin.');
  const fromStdin = args['password-stdin'] === true;
  if (fromStdin && args.confirm !== true) throw new Error('Non-interactive recovery requires --confirm.');
  if (!fromStdin && !stdin.isTTY) throw new Error('Run this command in an interactive terminal, or use --password-stdin with --confirm.');

  let email = typeof args.email === 'string' ? args.email.trim().toLowerCase() : '';
  if (!email && !fromStdin) email = (await ask('Super administrator email: ')).toLowerCase();
  if (!email) throw new Error('Provide the super administrator email with --email.');

  const client = new pg.Client({ connectionString: env.DATABASE_URL });
  await client.connect();
  try {
    const find = async (lock: boolean) => {
      const { rows } = await client.query<{ id: string; email: string; role: string; status: string }>(
        `SELECT id, email, role, status FROM admin_users WHERE lower(email) = $1${lock ? ' FOR UPDATE' : ''}`,
        [email]
      );
      const account = rows[0];
      if (!account) throw new Error('No administrator has that email address.');
      if (account.role !== 'super_admin') {
        throw new Error('That account is not a super administrator. A super administrator can reset it from Users & access.');
      }
      if (account.status !== 'active') throw new Error('That account is not active. Recovery does not reactivate accounts.');
      return account;
    };

    const account = await find(false);
    const target = new URL(env.DATABASE_URL);
    console.log(`Database: ${target.pathname.slice(1)} on ${target.host}`);
    console.log(`Account:  ${account.email} (super_admin)`);

    let password: string;
    if (fromStdin) {
      password = await readPasswordFromStdin();
    } else {
      password = await promptHidden('New password (min 12 chars, upper/lower/number): ');
      if (password !== (await promptHidden('Confirm new password: '))) throw new Error('Passwords do not match.');
    }
    const weakness = validatePasswordStrength(password);
    if (weakness) throw new Error(weakness);

    if (!fromStdin) {
      const typed = await ask('This signs the account out everywhere. Type the email address to confirm: ');
      if (typed.toLowerCase() !== email) throw new Error('Confirmation did not match. Nothing was changed.');
    }

    const passwordHash = await hashPassword(password);
    await client.query('BEGIN');
    try {
      const locked = await find(true);
      const sessionsRevoked = await replacePasswordHash(client, locked.id, passwordHash);
      await recordAuditLog(
        {
          actorAdminId: null,
          actorLabel: 'cli:recover-super-admin',
          action: 'admin.password.recovered',
          entityType: 'admin_user',
          entityId: locked.id,
          metadata: { targetEmail: locked.email, source: 'cli', sessionsRevoked }
        },
        client as unknown as pg.PoolClient
      );
      await client.query('COMMIT');
      console.log(`Password reset for ${locked.email}. Sessions signed out: ${sessionsRevoked}.`);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    }
  } finally {
    await client.end();
  }
}

main().catch((err: Error) => {
  console.error(`Super administrator recovery failed: ${err.message}`);
  process.exitCode = 1;
});
