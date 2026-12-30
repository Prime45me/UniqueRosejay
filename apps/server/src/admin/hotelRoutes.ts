import express, { Router, type Request, type RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import { hasHotelTables } from '../hotels/tables.js';
import { ApiError, asyncHandler, sendData, validate } from '../lib/http.js';
import { requireAllowedOrigin } from '../lib/security.js';
import { getAdminContext, requireAdminAuth, requirePermission } from './auth.js';
import { getAdminReservation, listReservations, updateReservation } from './hotelReservations.js';
import {
  addHotelImage,
  createHotel,
  createRoomType,
  deleteRoomType,
  getAdminHotel,
  listAdminHotels,
  removeHotelImage,
  reorderHotelImages,
  updateHotel,
  updateHotelImage,
  updateRoomType,
  uploadHotelImage,
  type Actor
} from './hotels.js';
import {
  addHotelImageBody,
  createHotelBody,
  createRoomTypeBody,
  reservationListQuery,
  roomTypeParams,
  updateHotelBody,
  updateHotelImageBody,
  updateReservationBody,
  updateRoomTypeBody,
  uploadHotelImageQuery,
  type ReservationListQuery,
  type UploadHotelImageQuery
} from './hotelSchemas.js';
import { imageParams, reorderImagesBody, uuidIdParams } from './storeOpsSchemas.js';

/*
 * /api/admin/hotels and /api/admin/hotel-reservations, mounted inside the admin router.
 * Reading needs hotels:read (every administrator). Every change needs hotels:manage (super_admin only).
 */

export const hotelAdminRouter = Router();

const limiter = (max: number) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many requests. Please wait and try again.' } }
  });
const apiLimit = limiter(600);
const uploadLimit = limiter(60);

const installed: RequestHandler = asyncHandler(async (_req, _res, next) => {
  if (!(await hasHotelTables())) {
    throw new ApiError(503, 'HOTELS_NOT_INSTALLED', 'Hotels management is not set up on this database yet. Migration 0008 has to be applied first.');
  }
  next();
});

const read = [apiLimit, requireAdminAuth, requirePermission('hotels:read'), installed];
const manage = [requireAllowedOrigin, apiLimit, requireAdminAuth, requirePermission('hotels:manage'), installed];
const upload = [requireAllowedOrigin, uploadLimit, requireAdminAuth, requirePermission('hotels:manage'), installed];
/** Runs after the permission check, so nobody else can make the server read an upload. */
const rawImageBody = express.raw({ type: () => true, limit: '5mb' });

const query = <T>(req: Request) => (req as Request & { validatedQuery: T }).validatedQuery;
const id = (req: Request) => String(req.params.id);
const actor = (req: Request): Actor => ({ admin: getAdminContext(req).admin, ip: req.ip ?? null });
const respond = (work: (req: Request) => Promise<unknown>, status = 200) =>
  asyncHandler(async (req, res) => sendData(res, await work(req), { status }));

// ---- Hotels ---------------------------------------------------------------------------------

hotelAdminRouter.get('/hotels', read, respond(() => listAdminHotels()));
hotelAdminRouter.post('/hotels', manage, validate('body', createHotelBody), respond((req) => createHotel(actor(req), req.body), 201));
hotelAdminRouter.get('/hotels/:id', read, validate('params', uuidIdParams), respond((req) => getAdminHotel(id(req))));
hotelAdminRouter.patch(
  '/hotels/:id',
  manage,
  validate('params', uuidIdParams),
  validate('body', updateHotelBody),
  respond((req) => updateHotel(actor(req), id(req), req.body))
);

// ---- Accommodation categories ---------------------------------------------------------------

hotelAdminRouter.post(
  '/hotels/:id/room-types',
  manage,
  validate('params', uuidIdParams),
  validate('body', createRoomTypeBody),
  respond((req) => createRoomType(actor(req), id(req), req.body), 201)
);
hotelAdminRouter.patch(
  '/hotels/:id/room-types/:roomTypeId',
  manage,
  validate('params', roomTypeParams),
  validate('body', updateRoomTypeBody),
  respond((req) => updateRoomType(actor(req), id(req), String(req.params.roomTypeId), req.body))
);
hotelAdminRouter.delete(
  '/hotels/:id/room-types/:roomTypeId',
  manage,
  validate('params', roomTypeParams),
  respond((req) => deleteRoomType(actor(req), id(req), String(req.params.roomTypeId)))
);

// ---- Photographs ----------------------------------------------------------------------------

hotelAdminRouter.post(
  '/hotels/:id/images',
  manage,
  validate('params', uuidIdParams),
  validate('body', addHotelImageBody),
  respond((req) => addHotelImage(actor(req), id(req), req.body), 201)
);
hotelAdminRouter.post(
  '/hotels/:id/images/upload',
  upload,
  validate('params', uuidIdParams),
  validate('query', uploadHotelImageQuery),
  rawImageBody,
  respond((req) => uploadHotelImage(actor(req), id(req), req.body, req.headers['content-type'], query<UploadHotelImageQuery>(req)), 201)
);
hotelAdminRouter.patch(
  '/hotels/:id/images/order',
  manage,
  validate('params', uuidIdParams),
  validate('body', reorderImagesBody),
  respond((req) => reorderHotelImages(actor(req), id(req), req.body))
);
hotelAdminRouter.patch(
  '/hotels/:id/images/:imageId',
  manage,
  validate('params', imageParams),
  validate('body', updateHotelImageBody),
  respond((req) => updateHotelImage(actor(req), id(req), String(req.params.imageId), req.body))
);
hotelAdminRouter.delete(
  '/hotels/:id/images/:imageId',
  manage,
  validate('params', imageParams),
  respond((req) => removeHotelImage(actor(req), id(req), String(req.params.imageId)))
);

// ---- Reservation requests -------------------------------------------------------------------

hotelAdminRouter.get(
  '/hotel-reservations',
  read,
  validate('query', reservationListQuery),
  asyncHandler(async (req, res) => {
    const result = await listReservations(query<ReservationListQuery>(req));
    sendData(res, result.items, { meta: result.meta });
  })
);
hotelAdminRouter.get('/hotel-reservations/:id', read, validate('params', uuidIdParams), respond((req) => getAdminReservation(id(req))));
hotelAdminRouter.patch(
  '/hotel-reservations/:id',
  manage,
  validate('params', uuidIdParams),
  validate('body', updateReservationBody),
  respond((req) => updateReservation(actor(req), id(req), req.body))
);
