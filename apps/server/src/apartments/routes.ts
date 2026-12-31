import { APARTMENTS } from '../stays/division.js';
import { listingRouter, stayRequestRouter } from '../stays/routes.js';
import { apartmentReservationsOpen, getApartment, listApartments } from './apartments.js';
import { assertApartmentReservationsOpen, createApartmentReservation, getApartmentReservation } from './reservations.js';
import { createApartmentReservationBody } from './schemas.js';

/* /api/apartments (public listings) and /api/apartment-reservations (requests). */

export const apartmentRouter = listingRouter({ list: listApartments, get: getApartment, reservationsOpen: apartmentReservationsOpen });

export const apartmentReservationRouter = stayRequestRouter({
  division: APARTMENTS,
  schema: createApartmentReservationBody,
  assertOpen: assertApartmentReservationsOpen,
  create: createApartmentReservation,
  get: getApartmentReservation
});
