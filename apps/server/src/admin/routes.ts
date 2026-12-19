import { Router, type Request } from 'express';
import rateLimit from 'express-rate-limit';
import { asyncHandler, sendData, validate } from '../lib/http.js';
import { requireAllowedOrigin } from '../lib/security.js';
import { getAdminContext, loginAdmin, logoutAdmin, requireAdminAuth, requirePermission } from './auth.js';
import {
  adminIdParams,
  adminLoginBody,
  auditLogQuery,
  createAdminUserBody,
  updateAdminUserBody,
  type AdminLoginBody,
  type AuditLogQuery,
  type CreateAdminUserBody,
  type UpdateAdminUserBody
} from './schemas.js';
import {
  createAdminUser,
  getAdminOverview,
  getAdminStoreSummary,
  listAdminUsers,
  listAuditLogs,
  updateAdminUser
} from './service.js';

/*
 * /api/admin — centralized enterprise administration API.
 * Strictly authenticated via HttpOnly opaque server-side sessions (admin_sessions).
 * Never cache responses; CSRF-checked via Origin allowlist on mutations.
 */

export const adminRouter = Router();

const loginLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many sign-in attempts. Please wait and try again.' } }
});

const adminApiLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false
});

const query = <T>(req: Request) => (req as Request & { validatedQuery: T }).validatedQuery;

adminRouter.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

// ---- Authentication -------------------------------------------------------------------------

adminRouter.post(
  '/auth/login',
  requireAllowedOrigin,
  loginLimit,
  validate('body', adminLoginBody),
  asyncHandler(async (req, res) => {
    const body = req.body as AdminLoginBody;
    const admin = await loginAdmin(req, res, body.email, body.password);
    sendData(res, { admin });
  })
);

adminRouter.post(
  '/auth/logout',
  requireAllowedOrigin,
  adminApiLimit,
  asyncHandler(async (req, res) => {
    await logoutAdmin(req, res);
    sendData(res, { signedOut: true });
  })
);

adminRouter.get(
  '/auth/me',
  adminApiLimit,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    sendData(res, { admin });
  })
);

// ---- Overview & Store -----------------------------------------------------------------------

adminRouter.get(
  '/overview',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('dashboard:read'),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    sendData(res, await getAdminOverview(admin));
  })
);

adminRouter.get(
  '/store/summary',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('store:read'),
  asyncHandler(async (_req, res) => {
    sendData(res, await getAdminStoreSummary());
  })
);

// ---- Administrators & Audit (super_admin) ---------------------------------------------------

adminRouter.get(
  '/users',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('admins:read'),
  asyncHandler(async (_req, res) => {
    sendData(res, await listAdminUsers());
  })
);

adminRouter.post(
  '/users',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  requirePermission('admins:manage'),
  validate('body', createAdminUserBody),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    const created = await createAdminUser(admin, req.body as CreateAdminUserBody, req.ip ? String(req.ip) : null);
    sendData(res, created, { status: 201 });
  })
);

adminRouter.patch(
  '/users/:id',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  requirePermission('admins:manage'),
  validate('params', adminIdParams),
  validate('body', updateAdminUserBody),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    const updated = await updateAdminUser(
      admin,
      String(req.params.id),
      req.body as UpdateAdminUserBody,
      req.ip ? String(req.ip) : null
    );
    sendData(res, updated);
  })
);

adminRouter.get(
  '/audit-logs',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('audit:read'),
  validate('query', auditLogQuery),
  asyncHandler(async (req, res) => {
    const q = query<AuditLogQuery>(req);
    const result = await listAuditLogs(q.limit, q.offset);
    sendData(res, result.items, { meta: result.meta });
  })
);
