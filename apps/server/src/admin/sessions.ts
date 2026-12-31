import { pool } from '../db/client.js';
import { recordAuditLog } from './audit.js';
import type { AdminRequestContext } from './auth.js';

/** Where this administrator is signed in now. Only ever their own sessions; tokens are never returned. */
export async function listOwnSessions({ admin, sessionId }: AdminRequestContext) {
  const { rows } = await pool.query<{ id: string; userAgent: string | null; createdAt: Date; lastSeenAt: Date }>(
    `SELECT id, user_agent AS "userAgent", created_at AS "createdAt", last_seen_at AS "lastSeenAt"
       FROM admin_sessions
      WHERE admin_id = $1 AND revoked_at IS NULL AND expires_at > now()
      ORDER BY last_seen_at DESC, id`,
    [admin.id]
  );
  return rows.map(({ id, ...session }) => ({ ...session, current: id === sessionId }));
}

/** Ends every session of this administrator, including the one making the request. */
export async function signOutEverywhere({ admin }: AdminRequestContext, ipAddress: string | null) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rowCount } = await client.query('UPDATE admin_sessions SET revoked_at = now() WHERE admin_id = $1 AND revoked_at IS NULL', [admin.id]);
    await recordAuditLog(
      {
        actorAdminId: admin.id,
        actorLabel: admin.email,
        action: 'admin.logout_everywhere',
        entityType: 'admin_user',
        entityId: admin.id,
        metadata: { sessionsEnded: rowCount ?? 0 },
        ipAddress
      },
      client
    );
    await client.query('COMMIT');
    return { sessionsEnded: rowCount ?? 0 };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
