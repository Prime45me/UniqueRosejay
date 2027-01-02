import { setTimeout as sleep } from 'node:timers/promises';
import { env } from '../config/env.js';
import { pool } from '../db/client.js';
import { EmailError, sendEmail, type OutgoingEmail } from '../emails/resend.js';
import { renderPasswordChangedEmail, renderPasswordResetEmail } from '../emails/templates.js';
import { ApiError } from '../lib/http.js';
import { hashToken, newToken } from '../lib/security.js';
import { recordAuditLog } from './audit.js';
import { replacePasswordHash } from './credentials.js';
import { hashPassword } from './passwords.js';
import type { ResetPasswordByEmailBody } from './schemas.js';

/*
 * Resetting a forgotten administrator password with an emailed link.
 *
 * - The link's token exists only in the email; the database keeps its hash. That is why these emails are sent
 *   directly and not through notification_outbox, whose rows would have to hold the token.
 * - The caller always gets the same answer, before the account is looked up, so neither the reply nor its
 *   timing tells whether an address belongs to an administrator.
 * - A link works once, for a short time, only for an active account, and never after any password change.
 */

export const RESET_LINK_MINUTES = 30;
const MAX_LINKS_PER_HOUR = 3;
/** The person is waiting and the link expires soon, so a failed email is retried for seconds, not hours. */
const RETRY_SECONDS = [2, 10];

const invalidLink = () =>
  new ApiError(400, 'RESET_LINK_INVALID', 'This link has expired or has already been used. Ask for a new one.');

async function deliver(email: Omit<OutgoingEmail, 'replyTo'>, key: string) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await sendEmail({ ...email, replyTo: null }, key);
      return true;
    } catch (error) {
      if (!(error instanceof EmailError) || !error.retry || attempt >= RETRY_SECONDS.length) {
        console.error('An administrator password email was not sent:', (error as Error).message);
        return false;
      }
      await sleep(RETRY_SECONDS[attempt] * 1000);
    }
  }
}

/** Answers at once; the lookup and the email follow in the background. */
export function requestPasswordReset(email: string, ipAddress: string | null) {
  // Said to everybody alike, so it reveals nothing about the address.
  if (!env.email || !env.corsOrigins[0]) {
    throw new ApiError(503, 'EMAIL_NOT_CONFIGURED', 'Password emails are not available at the moment. Ask a super administrator to reset your password.');
  }
  sendResetLink(email, ipAddress).catch((error) => console.error('Could not prepare a password reset:', (error as Error).message));
}

async function sendResetLink(email: string, ipAddress: string | null) {
  const token = newToken();
  let account: { id: string; email: string; status: string } | undefined;
  let linkId: string | undefined;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // The row lock makes the hourly limit exact and orders this link before or after any password change.
    account = (
      await client.query<{ id: string; email: string; status: string }>('SELECT id, email, status FROM admin_users WHERE lower(email) = $1 FOR UPDATE', [email])
    ).rows[0];
    if (account?.status === 'active') {
      const { rows } = await client.query<{ id: string }>(
        `INSERT INTO admin_password_resets (admin_id, token_hash, expires_at)
         SELECT $1, $2, clock_timestamp() + make_interval(mins => $3)
          WHERE (SELECT count(*) FROM admin_password_resets WHERE admin_id = $1 AND created_at > now() - interval '1 hour') < $4
         RETURNING id`,
        [account.id, hashToken(token), RESET_LINK_MINUTES, MAX_LINKS_PER_HOUR]
      );
      linkId = rows[0]?.id;
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  if (!account) return;

  let outcome = account.status === 'active' ? 'too_many_requests' : 'account_inactive';
  if (linkId) {
    // The token follows "#", which browsers never send to a server, so it stays out of logs and Referer headers.
    const link = `${env.corsOrigins[0]}/admin/reset-password#${token}`;
    const sent = await deliver({ to: account.email, ...renderPasswordResetEmail(account.email, link, RESET_LINK_MINUTES) }, `urj-reset-${linkId}`);
    outcome = sent ? 'email_sent' : 'email_failed';
  }
  // Nobody has signed in, so the entry names the account but no actor.
  await recordAuditLog({
    actorAdminId: null,
    actorLabel: 'forgot-password form',
    action: 'admin.password.reset_requested',
    entityType: 'admin_user',
    entityId: account.id,
    metadata: { targetEmail: account.email, outcome },
    ipAddress
  });
}

export async function resetPasswordByEmail(input: ResetPasswordByEmailBody, ipAddress: string | null) {
  const tokenHash = hashToken(input.token);
  const usable = `FROM admin_password_resets r JOIN admin_users u ON u.id = r.admin_id
                 WHERE r.token_hash = $1 AND r.expires_at > clock_timestamp() AND r.created_at > u.password_changed_at AND u.status = 'active'`;
  // Checked first without a lock, so a made-up token costs no password hashing.
  if (!(await pool.query(`SELECT 1 ${usable}`, [tokenHash])).rowCount) throw invalidLink();
  const passwordHash = await hashPassword(input.newPassword);

  const client = await pool.connect();
  let account: { id: string; email: string; link_id: string } | undefined;
  try {
    await client.query('BEGIN');
    // Lock first, then check again: of two simultaneous uses, the second sees the first one's password change.
    await client.query('SELECT 1 FROM admin_users WHERE id = (SELECT admin_id FROM admin_password_resets WHERE token_hash = $1) FOR UPDATE', [tokenHash]);
    account = (await client.query<{ id: string; email: string; link_id: string }>(`SELECT u.id, u.email, r.id AS link_id ${usable}`, [tokenHash])).rows[0];
    if (!account) throw invalidLink();
    const sessionsRevoked = await replacePasswordHash(client, account.id, passwordHash);
    await recordAuditLog(
      {
        actorAdminId: account.id,
        actorLabel: account.email,
        action: 'admin.password.reset_by_email',
        entityType: 'admin_user',
        entityId: account.id,
        metadata: { sessionsRevoked },
        ipAddress
      },
      client
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  // Tells the owner at once if it was not them. The change stands whether or not this email arrives.
  void deliver({ to: account.email, ...renderPasswordChangedEmail(account.email) }, `urj-reset-done-${account.link_id}`);
}
