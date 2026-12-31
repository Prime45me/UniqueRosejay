import { HOTELS } from '../stays/division.js';
import { listingRouter, stayRequestRouter } from '../stays/routes.js';
import { getHotel, listHotels, reservationsOpen } from './hotels.js';
import { assertReservationsOpen, createReservation, getReservation } from './reservations.js';
import { createReservationBody } from './schemas.js';

/* /api/hotels (public listings) and /api/hotel-reservations (requests). */

export const hotelRouter = listingRouter({ list: listHotels, get: getHotel, reservationsOpen });

export const hotelReservationRouter = stayRequestRouter({
  division: HOTELS,
  schema: createReservationBody,
  assertOpen: assertReservationsOpen,
  create: createReservation,
  get: getReservation
});
