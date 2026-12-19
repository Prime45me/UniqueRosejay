import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';
import pg from 'pg';
import { z } from 'zod';
import { env } from '../config/env.js';
import { recordAuditLog } from './audit.js';
import { hashPassword, validatePasswordStrength } from './passwords.js';
import { ADMIN_ROLES, type AdminRole } from './permissions.js';

/*
 * Secure administrator provisioning CLI (no public registration endpoint exists).
 *
 * Interactive (prompts for password with hidden input and confirmation):
 *   npm run admin:provision --workspace apps/server -- --email admin@example.com --name "Full Name"
 *
 * Non-interactive (password via stdin or ADMIN_PROVISION_PASSWORD env var; NEVER via CLI flags):
 *   $env:ADMIN_PROVISION_PASSWORD = "..."
 *   npm run admin:provision --workspace apps/server -- --email admin@example.com --name "Full Name" --confirm
 *
 * The very first administrator provisioned in an empty admin_users table ALWAYS receives `super_admin`.
 */

function parseArgs(argv: string[]) {
  const args: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    if (key === 'password' || key === 'pass') {
      throw new Error('Do not pass passwords as CLI arguments. Use the interactive prompt, --password-stdin, or ADMIN_PROVISION_PASSWORD.');
    }
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      args[key] = next;
      i += 1;
    } else {
      args[key] = true;
    }
  }
  return args;
}

async function promptHidden(promptText: string): Promise<string> {
  if (!stdin.isTTY) {
    throw new Error('Interactive password prompt requires a TTY. Use --password-stdin or ADMIN_PROVISION_PASSWORD.');
  }
  stdout.write(promptText);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding('utf8');

  let value = '';
  return new Promise((resolve, reject) => {
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.removeListener('data', onData);
          stdout.write('\n');
          resolve(value);
          return;
        }
        if (ch === '\u0003') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.removeListener('data', onData);
          stdout.write('\n');
          reject(new Error('Provisioning cancelled.'));
          return;
        }
        if (ch === '\u007f' || ch === '\b') {
          if (value.length > 0) value = value.slice(0, -1);
          continue;
        }
        value += ch;
      }
    };
    stdin.on('data', onData);
  });
}

async function readPasswordFromStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const rawEmail = typeof args.email === 'string' ? args.email : '';
  const rawName = typeof args.name === 'string' ? args.name : '';
  const rawRole = typeof args.role === 'string' ? args.role : undefined;
  const confirmedFlag = args.confirm === true;
  const passwordFromStdin = args['password-stdin'] === true;

  let email = rawEmail;
  let fullName = rawName;
  let rl: ReturnType<typeof createInterface> | null = null;

  try {
    if ((!email || !fullName) && stdin.isTTY) {
      rl = createInterface({ input: stdin, output: stdout });
      if (!email) email = (await rl.question('Administrator email: ')).trim();
      if (!fullName) fullName = (await rl.question('Full name: ')).trim();
      rl.close();
      rl = null;
    }

    const emailParsed = z.string().trim().min(3).max(254).email().transform((v) => v.toLowerCase()).safeParse(email);
    if (!emailParsed.success) {
      throw new Error('Provide a valid email address with --email.');
    }
    const nameParsed = z.string().trim().min(2).max(160).safeParse(fullName);
    if (!nameParsed.success) {
      throw new Error('Provide a full name (2–160 characters) with --name.');
    }

    let password = '';
    if (process.env.ADMIN_PROVISION_PASSWORD) {
      password = process.env.ADMIN_PROVISION_PASSWORD;
    } else if (passwordFromStdin) {
      password = await readPasswordFromStdin();
    } else {
      password = await promptHidden('Password (min 12 chars, upper/lower/number): ');
      const confirmPw = await promptHidden('Confirm password: ');
      if (password !== confirmPw) throw new Error('Passwords do not match.');
    }

    const pwError = validatePasswordStrength(password);
    if (pwError) throw new Error(pwError);

    let requestedRole: AdminRole = 'super_admin';
    if (rawRole !== undefined) {
      if (!(ADMIN_ROLES as readonly string[]).includes(rawRole)) {
        throw new Error(`Invalid role "${rawRole}". Allowed: ${ADMIN_ROLES.join(', ')}.`);
      }
      requestedRole = rawRole as AdminRole;
    }

    const client = new pg.Client({ connectionString: env.DATABASE_URL });
    await client.connect();
    try {
      const tableCheck = await client.query<{ exists: boolean }>(
        'SELECT to_regclass($1) IS NOT NULL AS exists',
        ['admin_users']
      );
      if (!tableCheck.rows[0].exists) {
        throw new Error('Table admin_users does not exist. Run migrations (0002_admin.sql) first.');
      }

      const existingCountRes = await client.query<{ n: number }>('SELECT count(*)::int AS n FROM admin_users');
      const isFirstAdmin = existingCountRes.rows[0].n === 0;
      const effectiveRole: AdminRole = isFirstAdmin ? 'super_admin' : requestedRole;

      const dup = await client.query('SELECT id FROM admin_users WHERE lower(email) = $1', [emailParsed.data]);
      if (dup.rows.length > 0) {
        throw new Error('An administrator with that email address already exists. Refusing to create a duplicate.');
      }

      if (!confirmedFlag) {
        if (!stdin.isTTY || passwordFromStdin) {
          throw new Error('Non-interactive provisioning requires --confirm.');
        }
        rl = createInterface({ input: stdin, output: stdout });
        const answer = (
          await rl.question(
            `Create ${effectiveRole} account for ${emailParsed.data} (${nameParsed.data})? Type YES to confirm: `
          )
        ).trim();
        rl.close();
        rl = null;
        if (answer !== 'YES') {
          throw new Error('Provisioning cancelled.');
        }
      }

      const passwordHash = await hashPassword(password);
      await client.query('BEGIN');
      try {
        const inserted = await client.query<{ id: string; email: string; full_name: string; role: AdminRole }>(
          `INSERT INTO admin_users (email, full_name, password_hash, role, status)
           VALUES ($1, $2, $3, $4, 'active')
           RETURNING id, email, full_name, role`,
          [emailParsed.data, nameParsed.data, passwordHash, effectiveRole]
        );
        const created = inserted.rows[0];
        await recordAuditLog(
          {
            actorAdminId: null,
            actorLabel: 'cli:provision-admin',
            action: 'admin.created',
            entityType: 'admin_user',
            entityId: created.id,
            metadata: {
              email: created.email,
              role: created.role,
              source: 'cli',
              isFirstAdmin
            }
          },
          client as unknown as pg.PoolClient
        );
        await client.query('COMMIT');
        console.log(
          `Provisioned ${created.role} administrator: ${created.email} (${created.full_name})${
            isFirstAdmin ? ' [first administrator]' : ''
          }`
        );
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    } finally {
      await client.end();
    }
  } finally {
    if (rl) rl.close();
  }
}

main().catch((err: Error) => {
  console.error(`Admin provisioning failed: ${err.message}`);
  process.exitCode = 1;
});
