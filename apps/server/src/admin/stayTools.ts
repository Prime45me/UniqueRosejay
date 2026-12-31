import express, { Router, type Request, type RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import type { PoolClient } from 'pg';
import type { ZodType } from 'zod';
import { pool } from '../db/client.js';
import { ApiError, asyncHandler, sendData, validate } from '../lib/http.js';
import { requireAllowedOrigin } from '../lib/security.js';
import type { StayDivision } from '../stays/division.js';
import { recordAuditLog } from './audit.js';
import { getAdminContext, requireAdminAuth, requirePermission, type AuthenticatedAdmin } from './auth.js';
import type { Permission } from './permissions.js';
import type { createStayImages } from './stayImages.js';
import type { createStayRequestAdmin } from './stayRequests.js';
import {
  addStayImageBody,
  updateReservationBody,
  updateStayImageBody,
  uploadStayImageQuery,
  type ReservationListQuery,
  type UploadStayImageQuery
} from './staySchemas.js';
import { imageParams, reorderImagesBody, uuidIdParams } from './storeOpsSchemas.js';

/* What the Hotels and Apartments administration have in common: transactions, audit entries, guards and routes. */

export interface Actor {
  admin: AuthenticatedAdmin;
  ip: string | null;
}

/** Runs the work in one transaction. `conflict` words a unique-constraint error. */
export async function stayTransaction<T>(division: StayDivision, work: (client: PoolClient) => Promise<T>, conflict?: (constraint: string) => string | undefined): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    const { code, constraint = '' } = err as { code?: string; constraint?: string };
    if (code === '23505') throw ApiError.conflict(conflict?.(constraint) ?? 'This record already exists.');
    if (code === '23514') throw ApiError.badRequest(`A value is outside what ${division.label}s allows.`);
    throw err;
  } finally {
    client.release();
  }
}

export const auditStay = (client: PoolClient, actor: Actor, action: string, entityType: string, entityId: string, metadata: Record<string, unknown>) =>
  recordAuditLog(
    { actorAdminId: actor.admin.id, actorLabel: actor.admin.email, action, entityType, entityId, metadata, ipAddress: actor.ip },
    client
  );

/** A published listing needs these; the database enforces it too. */
export function assertPublishable(division: StayDivision, next: { location: string | null; summary: string | null; description: string | null }, alreadyPublished: boolean) {
  const missing = (['location', 'summary', 'description'] as const).filter((field) => !next[field]);
  if (!missing.length) return;
  const noun = division.owner === 'hotel' ? 'A published hotel' : 'A published apartment';
  throw ApiError.badRequest(
    alreadyPublished ? `${noun} needs a ${missing.join(', ')}. Unpublish it first, or fill this in.` : `Add a ${missing.join(', ')} before publishing.`,
    missing.map((field) => ({ path: field, message: 'Required to publish' }))
  );
}

/** Dashboard and notification counts. */
export async function stayCounts({ owner }: StayDivision) {
  const { rows } = await pool.query<{ published: number; drafts: number; newRequests: number; inReview: number }>(`
    SELECT (SELECT count(*)::int FROM ${owner}s WHERE is_published) AS published,
           (SELECT count(*)::int FROM ${owner}s WHERE NOT is_published) AS drafts,
           (SELECT count(*)::int FROM ${owner}_reservations WHERE status = 'REQUESTED') AS "newRequests",
           (SELECT count(*)::int FROM ${owner}_reservations WHERE status = 'IN_REVIEW') AS "inReview"
  `);
  return rows[0];
}

const limiter = (max: number) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many requests. Please wait and try again.' } }
  });
/** Runs after the permission check, so nobody else can make the server read an upload. */
const rawImageBody = express.raw({ type: () => true, limit: '5mb' });

export const routeId = (req: Request) => String(req.params.id);
export const routeActor = (req: Request): Actor => ({ admin: getAdminContext(req).admin, ip: req.ip ?? null });
export const respond = (work: (req: Request) => Promise<unknown>, status = 200) =>
  asyncHandler(async (req, res) => sendData(res, await work(req), { status }));
const query = <T>(req: Request) => (req as Request & { validatedQuery: T }).validatedQuery;

/**
 * Reading needs the division's read permission (every administrator). Every change needs its manage permission
 * (super_admin only).
 */
export function stayGuards(permissions: { read: Permission; manage: Permission }, tablesReady: () => Promise<boolean>, notInstalled: ApiError) {
  const installed: RequestHandler = asyncHandler(async (_req, _res, next) => {
    if (!(await tablesReady())) throw notInstalled;
    next();
  });
  const apiLimit = limiter(600);
  return {
    read: [apiLimit, requireAdminAuth, requirePermission(permissions.read), installed],
    manage: [requireAllowedOrigin, apiLimit, requireAdminAuth, requirePermission(permissions.manage), installed],
    upload: [requireAllowedOrigin, limiter(60), requireAdminAuth, requirePermission(permissions.manage), installed]
  };
}

/** Photograph and reservation-request routes for one division. */
export function mountStayRoutes(
  router: Router,
  division: StayDivision,
  { read, manage, upload }: ReturnType<typeof stayGuards>,
  images: ReturnType<typeof createStayImages>,
  requests: ReturnType<typeof createStayRequestAdmin>,
  listQuery: ZodType
) {
  const base = `/${division.owner}s/:id/images`;
  const imageId = (req: Request) => String(req.params.imageId);
  router.post(base, manage, validate('params', uuidIdParams), validate('body', addStayImageBody), respond((req) => images.add(routeActor(req), routeId(req), req.body), 201));
  router.post(
    `${base}/upload`,
    upload,
    validate('params', uuidIdParams),
    validate('query', uploadStayImageQuery),
    rawImageBody,
    respond((req) => images.upload(routeActor(req), routeId(req), req.body, req.headers['content-type'], query<UploadStayImageQuery>(req)), 201)
  );
  router.patch(`${base}/order`, manage, validate('params', uuidIdParams), validate('body', reorderImagesBody), respond((req) => images.reorder(routeActor(req), routeId(req), req.body)));
  router.patch(`${base}/:imageId`, manage, validate('params', imageParams), validate('body', updateStayImageBody), respond((req) => images.update(routeActor(req), routeId(req), imageId(req), req.body)));
  router.delete(`${base}/:imageId`, manage, validate('params', imageParams), respond((req) => images.remove(routeActor(req), routeId(req), imageId(req))));

  const requestBase = `/${division.owner}-reservations`;
  router.get(
    requestBase,
    read,
    validate('query', listQuery),
    asyncHandler(async (req, res) => {
      const result = await requests.list(query<ReservationListQuery>(req));
      sendData(res, result.items, { meta: result.meta });
    })
  );
  router.get(`${requestBase}/:id`, read, validate('params', uuidIdParams), respond((req) => requests.get(routeId(req))));
  router.patch(`${requestBase}/:id`, manage, validate('params', uuidIdParams), validate('body', updateReservationBody), respond((req) => requests.update(routeActor(req), routeId(req), req.body)));
}
