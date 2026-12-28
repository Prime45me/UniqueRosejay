import type { Request, RequestHandler, Response } from 'express';
import { pool } from '../db/client.js';
import { ApiError } from '../lib/http.js';
import { cookieOptions, hashToken, newToken, readCookie } from '../lib/security.js';
import { recordAuditLog } from './audit.js';
import { getDummyPasswordHash, verifyPassword } from './passwords.js';
import { getPermissionsForRole, hasPermission, type AdminRole, type AdminStatus, type Permission } from './permissions.js';

export const ADMIN_SESSION_COOKIE = 'urj_admin_session';
/** Session absolute lifetime (hours) — shorter than anonymous shopping carts. */
export const ADMIN_SESSION_TTL_HOURS = 12;
const ADMIN_COOKIE_MAX_AGE_DAYS = ADMIN_SESSION_TTL_HOURS / 24;

export interface AuthenticatedAdmin {
  id: string;
  email: string;
  fullName: string;
  role: AdminRole;
  status: AdminStatus;
  permissions: readonly Permission[];
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AdminRequestContext {
  admin: AuthenticatedAdmin;
  sessionId: string;
}

export function getAdminContext(req: Request): AdminRequestContext {
  const ctx = (req as Request & { adminAuth?: AdminRequestContext }).adminAuth;
  if (!ctx) throw ApiError.unauthorized();
  return ctx;
}

function clientIp(req: Request): string | null {
  return req.ip ? String(req.ip).slice(0, 64) : null;
}

function userAgent(req: Request): string | null {
  const ua = req.headers['user-agent'];
  return typeof ua === 'string' ? ua.slice(0, 512) : null;
}

export async function loginAdmin(
  req: Request,
  res: Response,
  email: string,
  password: string
): Promise<AuthenticatedAdmin> {
  const ip = clientIp(req);
  const normalizedEmail = email.toLowerCase();

  const { rows } = await pool.query<{
    id: string;
    email: string;
    full_name: string;
    password_hash: string;
    role: AdminRole;
    status: AdminStatus;
    last_login_at: Date | null;
    created_at: Date;
  }>(
    `SELECT id, email, full_name, password_hash, role, status, last_login_at, created_at
     FROM admin_users
     WHERE lower(email) = $1
     LIMIT 1`,
    [normalizedEmail]
  );

  const user = rows[0];
  // Always run scrypt verify to avoid leaking whether an email exists via response timing.
  const hashToCheck = user ? user.password_hash : await getDummyPasswordHash();
  const passwordValid = await verifyPassword(password, hashToCheck);

  if (!user || !passwordValid || user.status !== 'active') {
    await recordAuditLog({
      actorAdminId: user?.id ?? null,
      actorLabel: normalizedEmail,
      action: 'admin.login.failed',
      entityType: 'admin_user',
      entityId: user?.id ?? null,
      metadata: {
        reason: !user ? 'unknown_email' : !passwordValid ? 'invalid_password' : 'account_inactive'
      },
      ipAddress: ip
    });
    throw ApiError.unauthorized('Invalid email address or password.');
  }

  const rawToken = newToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + ADMIN_SESSION_TTL_HOURS * 60 * 60 * 1000);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Takes the account's row lock and re-checks the credential, so a login that verified the old password
    // cannot create a session after a password change or reset has already revoked them all.
    const stillValid = await client.query(
      `UPDATE admin_users SET last_login_at = now() WHERE id = $1 AND password_hash = $2 AND status = 'active'`,
      [user.id, user.password_hash]
    );
    if (stillValid.rowCount !== 1) throw ApiError.unauthorized('Invalid email address or password.');
    await client.query(
      `INSERT INTO admin_sessions (admin_id, token_hash, ip_address, user_agent, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [user.id, tokenHash, ip, userAgent(req), expiresAt.toISOString()]
    );
    await recordAuditLog(
      {
        actorAdminId: user.id,
        actorLabel: user.email,
        action: 'admin.login.succeeded',
        entityType: 'admin_user',
        entityId: user.id,
        metadata: { role: user.role },
        ipAddress: ip
      },
      client
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  res.cookie(ADMIN_SESSION_COOKIE, rawToken, cookieOptions(ADMIN_COOKIE_MAX_AGE_DAYS));

  return {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    role: user.role,
    status: user.status,
    permissions: getPermissionsForRole(user.role),
    lastLoginAt: new Date().toISOString(),
    createdAt: user.created_at.toISOString()
  };
}

/** Clears the cookie with matching flags (without maxAge/expires clash). */
export function clearAdminSessionCookie(res: Response): void {
  const opts = cookieOptions(0);
  delete opts.maxAge;
  res.clearCookie(ADMIN_SESSION_COOKIE, opts);
}

export async function logoutAdmin(req: Request, res: Response): Promise<void> {
  const token = readCookie(req, ADMIN_SESSION_COOKIE);
  const ip = clientIp(req);

  if (token) {
    const tokenHash = hashToken(token);
    const { rows } = await pool.query<{
      id: string;
      admin_id: string;
      email: string;
    }>(
      `UPDATE admin_sessions s
       SET revoked_at = now()
       FROM admin_users u
       WHERE s.token_hash = $1
         AND s.revoked_at IS NULL
         AND u.id = s.admin_id
       RETURNING s.id, s.admin_id, u.email`,
      [tokenHash]
    );
    if (rows[0]) {
      await recordAuditLog({
        actorAdminId: rows[0].admin_id,
        actorLabel: rows[0].email,
        action: 'admin.logout',
        entityType: 'admin_session',
        entityId: rows[0].id,
        ipAddress: ip
      });
    }
  }

  clearAdminSessionCookie(res);
}

/** Authenticates the incoming request via the HttpOnly session cookie. */
export const requireAdminAuth: RequestHandler = async (req, _res, next) => {
  try {
    const token = readCookie(req, ADMIN_SESSION_COOKIE);
    if (!token) {
      next(ApiError.unauthorized('Administrator sign-in required.'));
      return;
    }

    const tokenHash = hashToken(token);
    const { rows } = await pool.query<{
      session_id: string;
      expires_at: Date;
      revoked_at: Date | null;
      id: string;
      email: string;
      full_name: string;
      role: AdminRole;
      status: AdminStatus;
      last_login_at: Date | null;
      created_at: Date;
    }>(
      `SELECT
         s.id AS session_id,
         s.expires_at,
         s.revoked_at,
         u.id,
         u.email,
         u.full_name,
         u.role,
         u.status,
         u.last_login_at,
         u.created_at
       FROM admin_sessions s
       JOIN admin_users u ON u.id = s.admin_id
       WHERE s.token_hash = $1
       LIMIT 1`,
      [tokenHash]
    );

    const row = rows[0];
    if (!row || row.revoked_at !== null || row.expires_at.getTime() <= Date.now()) {
      next(ApiError.unauthorized('Session is invalid or has expired.'));
      return;
    }
    if (row.status !== 'active') {
      next(ApiError.forbidden('This administrator account is not active.'));
      return;
    }

    // Best-effort touch of last_seen_at without blocking auth on minor contention.
    pool.query('UPDATE admin_sessions SET last_seen_at = now() WHERE id = $1', [row.session_id]).catch(() => undefined);

    (req as Request & { adminAuth?: AdminRequestContext }).adminAuth = {
      sessionId: row.session_id,
      admin: {
        id: row.id,
        email: row.email,
        fullName: row.full_name,
        role: row.role,
        status: row.status,
        permissions: getPermissionsForRole(row.role),
        lastLoginAt: row.last_login_at ? row.last_login_at.toISOString() : null,
        createdAt: row.created_at.toISOString()
      }
    };
    next();
  } catch (err) {
    next(err);
  }
};

export function requirePermission(permission: Permission): RequestHandler {
  return (req, _res, next) => {
    const { admin } = getAdminContext(req);
    if (!hasPermission(admin.role, permission)) {
      next(ApiError.forbidden('You do not have permission to perform this action.'));
      return;
    }
    next();
  };
}
