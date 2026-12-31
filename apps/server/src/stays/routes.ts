import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import type { ZodType } from 'zod';
import { z } from 'zod';
import { asyncHandler, sendData, validate } from '../lib/http.js';
import { cookieOptions, readCookie, requireAllowedOrigin } from '../lib/security.js';
import type { StayDivision } from './division.js';
import { reservationCookieName } from './requests.js';
import { listingSlugParams } from './schemas.js';

/* Public routes shared by Hotels and Apartments. Each division gets its own rate-limit counters. */

const limiter = (max: number) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many requests. Please wait and try again.' } }
  });

/** Published listings: GET / and GET /:slug. */
export function listingRouter({ list, get, reservationsOpen }: { list: () => Promise<unknown>; get: (slug: string) => Promise<unknown>; reservationsOpen: () => boolean }) {
  const router = Router();
  const browseLimit = limiter(1500);
  router.get(
    '/',
    browseLimit,
    asyncHandler(async (_req, res) => sendData(res, await list(), { meta: { reservationsOpen: reservationsOpen() } }))
  );
  router.get(
    '/:slug',
    browseLimit,
    validate('params', listingSlugParams),
    asyncHandler(async (req, res) => sendData(res, await get(String(req.params.slug))))
  );
  return router;
}

/** Reservation requests: POST / and GET /:reference (access cookie + idempotency key). */
export function stayRequestRouter<Body>({
  division,
  schema,
  assertOpen,
  create,
  get
}: {
  division: StayDivision;
  schema: ZodType<Body>;
  assertOpen: () => Promise<void>;
  create: (body: Body) => Promise<{ reference: string; status: string; accessToken: string; replayed: boolean }>;
  get: (reference: string, accessToken: string | undefined) => Promise<unknown>;
}) {
  const router = Router();
  const requestLimit = limiter(120);
  const submitLimit = limiter(10);
  const params = z.object({ reference: z.string().regex(new RegExp(`^${division.referencePrefix}[A-Z0-9]{8}$`)) });

  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  router.post(
    '/',
    requestLimit,
    requireAllowedOrigin,
    asyncHandler(async (_req, _res, next) => {
      await assertOpen();
      next();
    }),
    validate('body', schema),
    // After validation, so correcting a form does not use up the strict limit.
    submitLimit,
    asyncHandler(async (req, res) => {
      const { reference, status, accessToken, replayed } = await create(req.body as Body);
      res.cookie(reservationCookieName(reference), accessToken, cookieOptions(90));
      sendData(res, { reference, status }, { status: replayed ? 200 : 201 });
    })
  );
  router.get(
    '/:reference',
    requestLimit,
    validate('params', params),
    asyncHandler(async (req, res) => {
      const reference = String(req.params.reference);
      sendData(res, await get(reference, readCookie(req, reservationCookieName(reference))));
    })
  );
  return router;
}
