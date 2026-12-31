import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { listApartments } from '../apartments/apartments.js';
import { asyncHandler, sendData } from '../lib/http.js';
import { settings } from './settings.js';

/** GET /api/site: the details every public page may show. The staff alert address is never included. */
export const siteRouter = Router();

siteRouter.get(
  '/',
  rateLimit({ windowMs: 15 * 60 * 1000, max: 600, standardHeaders: true, legacyHeaders: false }),
  asyncHandler(async (_req, res) => {
    const { contactEmail, contactPhone, contactWhatsapp, contactAddress, apartmentReservationsOpen } = settings();
    sendData(res, {
      contact: { email: contactEmail, phone: contactPhone, whatsapp: contactWhatsapp, address: contactAddress },
      apartmentRequestsOpen: apartmentReservationsOpen && (await listApartments()).length > 0
    });
  })
);
