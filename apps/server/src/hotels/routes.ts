import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { asyncHandler, sendData, validate } from '../lib/http.js';
import { cookieOptions, readCookie, requireAllowedOrigin } from '../lib/security.js';
import { getHotel, listHotels, reservationsOpen } from './hotels.js';
import { assertReservationsOpen, createReservation, getReservation, reservationCookieName } from './reservations.js';
import { createReservationBody, hotelSlugParams, reservationParams, type CreateReservationBody } from './schemas.js';

/* /api/hotels (public listings) and /api/hotel-reservations (requests; access cookie + idempotency key). */

const limiter = (max: number) => rateLimit({ windowMs: 15 * 60 * 1000, max, standardHeaders: true, legacyHeaders: false });
const browseLimit = limiter(1500);
const requestLimit = limiter(120);
const submitLimit = limiter(10);

export const hotelRouter = Router();

hotelRouter.get(
  '/',
  browseLimit,
  asyncHandler(async (_req, res) => sendData(res, await listHotels(), { meta: { reservationsOpen: reservationsOpen() } }))
);

hotelRouter.get(
  '/:slug',
  browseLimit,
  validate('params', hotelSlugParams),
  asyncHandler(async (req, res) => sendData(res, await getHotel(String(req.params.slug))))
);

export const hotelReservationRouter = Router();

hotelReservationRouter.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

hotelReservationRouter.post(
  '/',
  requestLimit,
  requireAllowedOrigin,
  asyncHandler(async (_req, _res, next) => {
    await assertReservationsOpen();
    next();
  }),
  validate('body', createReservationBody),
  // After validation, so correcting a form does not use up the strict limit.
  submitLimit,
  asyncHandler(async (req, res) => {
    const { reference, status, accessToken, replayed } = await createReservation(req.body as CreateReservationBody);
    res.cookie(reservationCookieName(reference), accessToken, cookieOptions(90));
    sendData(res, { reference, status }, { status: replayed ? 200 : 201 });
  })
);

hotelReservationRouter.get(
  '/:reference',
  requestLimit,
  validate('params', reservationParams),
  asyncHandler(async (req, res) => {
    const reference = String(req.params.reference);
    sendData(res, await getReservation(reference, readCookie(req, reservationCookieName(reference))));
  })
);
