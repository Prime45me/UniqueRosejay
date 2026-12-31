import { Router } from 'express';
import { hasApartmentTables } from '../apartments/tables.js';
import { ApiError, validate } from '../lib/http.js';
import { APARTMENTS } from '../stays/division.js';
import { apartmentImages, apartmentRequests, createApartment, getAdminApartment, listAdminApartments, updateApartment } from './apartments.js';
import { createApartmentBody, updateApartmentBody } from './apartmentSchemas.js';
import { apartmentReservationListQuery } from './staySchemas.js';
import { mountStayRoutes, respond, routeActor, routeId, stayGuards } from './stayTools.js';
import { uuidIdParams } from './storeOpsSchemas.js';

/* /api/admin/apartments and /api/admin/apartment-reservations, mounted inside the admin router. */

export const apartmentAdminRouter = Router();

const guards = stayGuards(
  { read: 'apartments:read', manage: 'apartments:manage' },
  hasApartmentTables,
  new ApiError(503, 'APARTMENTS_NOT_INSTALLED', 'Apartments management is not set up on this database yet. Migration 0009 has to be applied first.')
);
const { read, manage } = guards;

apartmentAdminRouter.get('/apartments', read, respond(() => listAdminApartments()));
apartmentAdminRouter.post('/apartments', manage, validate('body', createApartmentBody), respond((req) => createApartment(routeActor(req), req.body), 201));
apartmentAdminRouter.get('/apartments/:id', read, validate('params', uuidIdParams), respond((req) => getAdminApartment(routeId(req))));
apartmentAdminRouter.patch(
  '/apartments/:id',
  manage,
  validate('params', uuidIdParams),
  validate('body', updateApartmentBody),
  respond((req) => updateApartment(routeActor(req), routeId(req), req.body))
);

mountStayRoutes(apartmentAdminRouter, APARTMENTS, guards, apartmentImages, apartmentRequests, apartmentReservationListQuery);
