import type { RequestHandler } from 'express';
import { env } from '../config/env.js';
import { pool } from '../db/client.js';
import { hasPaymentTables } from '../payments/tables.js';

/*
 * Business settings a super administrator can change (site_settings, one row). They are refreshed at most
 * once a second, so a change reaches every server process quickly and a flood of requests adds no database load.
 */

export interface SiteSettings {
  contactEmail: string | null;
  contactPhone: string | null;
  contactWhatsapp: string | null;
  contactAddress: string | null;
  staffAlertEmail: string | null;
  hotelReservationsOpen: boolean;
  apartmentReservationsOpen: boolean;
  primaryCurrency: string;
  lowStockThreshold: number;
  /** Decimal text in the main currency. While this or the tax is null, checkout takes no payment. */
  deliveryCharge: string | null;
  taxPercent: string | null;
}

/** What applies until migration 0010 is in place: the same behaviour as before it existed. */
let current: SiteSettings = {
  contactEmail: null,
  contactPhone: null,
  contactWhatsapp: null,
  contactAddress: null,
  staffAlertEmail: null,
  hotelReservationsOpen: env.HOTEL_RESERVATIONS_ENABLED,
  apartmentReservationsOpen: env.APARTMENT_RESERVATIONS_ENABLED,
  primaryCurrency: 'GHS',
  lowStockThreshold: 3,
  deliveryCharge: null,
  taxPercent: null
};
let ready = false;
let loadedAt = 0;
let loading: Promise<unknown> | null = null;

/** False until migration 0010 is applied. Everything keeps working without it, but nothing can be saved. */
export async function hasSettingsTable(): Promise<boolean> {
  if (!ready) {
    const { rows } = await pool.query<{ ready: boolean }>("SELECT to_regclass('site_settings') IS NOT NULL AS ready");
    ready = rows[0].ready;
  }
  return ready;
}

/** The latest loaded settings. Available to every route mounted after withSettings. */
export const settings = () => current;

export async function loadSettings(): Promise<SiteSettings> {
  if (!(await hasSettingsTable())) return current;
  const { rows } = await pool.query<SiteSettings>(
    `SELECT contact_email AS "contactEmail", contact_phone AS "contactPhone", contact_whatsapp AS "contactWhatsapp",
            contact_address AS "contactAddress", staff_alert_email AS "staffAlertEmail",
            coalesce(hotel_reservations_open, $1) AS "hotelReservationsOpen",
            coalesce(apartment_reservations_open, $2) AS "apartmentReservationsOpen",
            primary_currency AS "primaryCurrency", low_stock_threshold AS "lowStockThreshold",
            ${(await hasPaymentTables()) ? 'delivery_charge' : 'NULL'} AS "deliveryCharge",
            ${(await hasPaymentTables()) ? 'tax_percent' : 'NULL'} AS "taxPercent"
       FROM site_settings`,
    [env.HOTEL_RESERVATIONS_ENABLED, env.APARTMENT_RESERVATIONS_ENABLED]
  );
  if (rows[0]) current = rows[0];
  loadedAt = Date.now();
  return current;
}

export const withSettings: RequestHandler = (_req, _res, next) => {
  if (Date.now() - loadedAt < 1000) return next();
  loading ??= loadSettings().finally(() => {
    loading = null;
  });
  loading.then(() => next(), next);
};
