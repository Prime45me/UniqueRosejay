import type { PoolClient } from 'pg';
import { pool } from '../db/client.js';
import { ApiError } from '../lib/http.js';
import { recordAuditLog } from './audit.js';
import type { AuthenticatedAdmin } from './auth.js';
import { hashPassword, verifyPassword } from './passwords.js';
import { hasPermission, type AdminRole, type AdminStatus } from './permissions.js';
import type { ChangeOwnPasswordBody, ResetAdminPasswordBody } from './schemas.js';

/*
 * Administrator password management.
 *
 * - Every change runs in one transaction holding a row lock on the account, so two requests can never
 *   both succeed with the same "current" password, and loginAdmin cannot slip in a session that was
 *   authenticated with the old password.
 * - Every change revokes ALL of the account's sessions, including the one making the request.
 * - Audit entries say who changed whose password, never the password or its hash.
 */

interface CredentialRow {
  id: string;
  email: string;
  role: AdminRole;
  status: AdminStatus;
  password_hash: string;
}

/**
 * Stores the new hash and revokes all of the account's sessions, which also ends every reset link emailed before.
 * Call inside a transaction that has locked the account. The time is the clock's, not the transaction's start, so
 * that it is later than any link made while this transaction waited for the lock.
 */
export async function replacePasswordHash(client: Pick<PoolClient, 'query'>, adminId: string, passwordHash: string): Promise<number> {
  await client.query('UPDATE admin_users SET password_hash = $2, password_changed_at = clock_timestamp() WHERE id = $1', [adminId, passwordHash]);
  const revoked = await client.query('UPDATE admin_sessions SET revoked_at = now() WHERE admin_id = $1 AND revoked_at IS NULL', [adminId]);
  return revoked.rowCount ?? 0;
}

const incorrectPassword = () =>
  // Not a 401: the session is still valid, and the web client must not treat this as being signed out.
  new ApiError(400, 'CURRENT_PASSWORD_INCORRECT', 'Your current password is incorrect.');

/** Locks the accounts in a fixed order, so two administrators resetting each other cannot deadlock. */
async function lockAccounts(client: PoolClient, ids: string[]) {
  const { rows } = await client.query<CredentialRow>(
    'SELECT id, email, role, status, password_hash FROM admin_users WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE',
    [ids]
  );
  return new Map(rows.map((row) => [row.id, row]));
}

export async function changeOwnPassword(actor: AuthenticatedAdmin, input: ChangeOwnPasswordBody, ipAddress: string | null) {
  const entry = { actorAdminId: actor.id, actorLabel: actor.email, entityType: 'admin_user', entityId: actor.id, ipAddress };
  let failure: string | null = null;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const self = (await lockAccounts(client, [actor.id])).get(actor.id);
    if (!self || self.status !== 'active') throw ApiError.unauthorized('Session is invalid or has expired.');

    if (!(await verifyPassword(input.currentPassword, self.password_hash))) {
      failure = 'incorrect_current';
      throw incorrectPassword();
    }
    if (input.newPassword === input.currentPassword) {
      failure = 'unchanged';
      throw ApiError.badRequest('Choose a new password that is different from your current one.');
    }

    const sessionsRevoked = await replacePasswordHash(client, actor.id, await hashPassword(input.newPassword));
    await recordAuditLog({ ...entry, action: 'admin.password.changed', metadata: { sessionsRevoked } }, client);
    await client.query('COMMIT');
    return { sessionsRevoked };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    if (failure) await recordAuditLog({ ...entry, action: 'admin.password.change_failed', metadata: { reason: failure } }, client);
    throw err;
  } finally {
    client.release();
  }
}

export async function resetAdminPassword(
  actor: AuthenticatedAdmin,
  targetId: string,
  input: ResetAdminPasswordBody,
  ipAddress: string | null
) {
  const entry = { actorAdminId: actor.id, actorLabel: actor.email, entityType: 'admin_user', entityId: targetId, ipAddress };
  let failure: string | null = null;
  let targetEmail: string | undefined;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const accounts = await lockAccounts(client, [actor.id, targetId]);
    const self = accounts.get(actor.id);
    const target = accounts.get(targetId);
    targetEmail = target?.email;

    // Re-checked under the lock: the actor may have been demoted or deactivated since authentication.
    if (!self || self.status !== 'active' || !hasPermission(self.role, 'admins:manage')) {
      failure = 'not_permitted';
      throw ApiError.forbidden('You do not have permission to perform this action.');
    }
    if (targetId === actor.id) {
      failure = 'own_account';
      throw ApiError.badRequest('Use “Change password” in Settings to change your own password.');
    }
    // Re-authentication: a stolen or unattended session alone cannot take over another account.
    if (!(await verifyPassword(input.currentPassword, self.password_hash))) {
      failure = 'incorrect_current';
      throw incorrectPassword();
    }
    if (!target) {
      failure = 'unknown_account';
      throw ApiError.notFound('Administrator not found.');
    }

    const sessionsRevoked = await replacePasswordHash(client, targetId, await hashPassword(input.newPassword));
    await recordAuditLog(
      { ...entry, action: 'admin.password.reset', metadata: { targetEmail: target.email, targetRole: target.role, sessionsRevoked } },
      client
    );
    await client.query('COMMIT');
    return { id: target.id, email: target.email, sessionsRevoked };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    if (failure) {
      await recordAuditLog({ ...entry, action: 'admin.password.reset_failed', metadata: { reason: failure, targetEmail } }, client);
    }
    throw err;
  } finally {
    client.release();
  }
}
