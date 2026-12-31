import { Router } from 'express';
import { hasHotelTables } from '../hotels/tables.js';
import { ApiError, validate } from '../lib/http.js';
import { HOTELS } from '../stays/division.js';
import { createHotel, createRoomType, deleteRoomType, getAdminHotel, hotelImages, hotelRequests, listAdminHotels, updateHotel, updateRoomType } from './hotels.js';
import { createHotelBody, createRoomTypeBody, roomTypeParams, updateHotelBody, updateRoomTypeBody } from './hotelSchemas.js';
import { hotelReservationListQuery } from './staySchemas.js';
import { mountStayRoutes, respond, routeActor, routeId, stayGuards } from './stayTools.js';
import { uuidIdParams } from './storeOpsSchemas.js';

/* /api/admin/hotels and /api/admin/hotel-reservations, mounted inside the admin router. */

export const hotelAdminRouter = Router();

const guards = stayGuards(
  { read: 'hotels:read', manage: 'hotels:manage' },
  hasHotelTables,
  new ApiError(503, 'HOTELS_NOT_INSTALLED', 'Hotels management is not set up on this database yet. Migration 0008 has to be applied first.')
);
const { read, manage } = guards;

// ---- Hotels ---------------------------------------------------------------------------------

hotelAdminRouter.get('/hotels', read, respond(() => listAdminHotels()));
hotelAdminRouter.post('/hotels', manage, validate('body', createHotelBody), respond((req) => createHotel(routeActor(req), req.body), 201));
hotelAdminRouter.get('/hotels/:id', read, validate('params', uuidIdParams), respond((req) => getAdminHotel(routeId(req))));
hotelAdminRouter.patch(
  '/hotels/:id',
  manage,
  validate('params', uuidIdParams),
  validate('body', updateHotelBody),
  respond((req) => updateHotel(routeActor(req), routeId(req), req.body))
);

// ---- Accommodation categories ---------------------------------------------------------------

hotelAdminRouter.post(
  '/hotels/:id/room-types',
  manage,
  validate('params', uuidIdParams),
  validate('body', createRoomTypeBody),
  respond((req) => createRoomType(routeActor(req), routeId(req), req.body), 201)
);
hotelAdminRouter.patch(
  '/hotels/:id/room-types/:roomTypeId',
  manage,
  validate('params', roomTypeParams),
  validate('body', updateRoomTypeBody),
  respond((req) => updateRoomType(routeActor(req), routeId(req), String(req.params.roomTypeId), req.body))
);
hotelAdminRouter.delete(
  '/hotels/:id/room-types/:roomTypeId',
  manage,
  validate('params', roomTypeParams),
  respond((req) => deleteRoomType(routeActor(req), routeId(req), String(req.params.roomTypeId)))
);

mountStayRoutes(hotelAdminRouter, HOTELS, guards, hotelImages, hotelRequests, hotelReservationListQuery);
