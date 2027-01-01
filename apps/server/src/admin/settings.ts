import { z } from 'zod';
import { env } from '../config/env.js';
import { pool } from '../db/client.js';
import { currencySchema } from '../lib/currency.js';
import { ApiError } from '../lib/http.js';
import { hasPaymentTables } from '../payments/tables.js';
import { hasSettingsTable, loadSettings, type SiteSettings } from '../settings/settings.js';
import { recordAuditLog } from './audit.js';
import type { AuthenticatedAdmin } from './auth.js';

/** An empty field clears the value. */
const optional = <T extends z.ZodType<string>>(schema: T) =>
  z.preprocess((value) => (typeof value === 'string' && value.trim() === '' ? null : value), schema.nullable()).optional();

const decimal = (pattern: RegExp, message: string) => optional(z.string({ error: message }).trim().regex(pattern, message));

const email = z.string().trim().max(254, 'This email address is too long.').email('Enter a valid email address.');

export const updateSettingsBody = z
  .object({
    contactEmail: optional(email),
    contactPhone: optional(z.string().trim().regex(/^(?=(?:\D*\d){5})[+()\d\s.-]{5,40}$/, 'Enter a phone number using digits, spaces and + ( ) -.')),
    contactWhatsapp: optional(
      z.string().trim().regex(/^\+(?=(?:\D*\d){8,15}\D*$)[1-9][\d\s]{7,30}$/, 'Start the WhatsApp number with + and the country code, for example +233.')
    ),
    contactAddress: optional(z.string().trim().min(5, 'Enter a fuller address.').max(300, 'Use 300 characters or fewer.')),
    staffAlertEmail: optional(email),
    hotelReservationsOpen: z.boolean().optional(),
    apartmentReservationsOpen: z.boolean().optional(),
    primaryCurrency: currencySchema.optional(),
    lowStockThreshold: z
      .number({ error: 'Enter a whole number.' })
      .int('Enter a whole number.')
      .min(1, 'Enter a number from 1 to 999.')
      .max(999, 'Enter a number from 1 to 999.')
      .optional(),
    deliveryCharge: decimal(/^\d{1,8}(\.\d{1,2})?$/, 'Enter an amount such as 30 or 30.50.'),
    taxPercent: decimal(/^(100(\.0{1,2})?|\d{1,2}(\.\d{1,2})?)$/, 'Enter a percentage from 0 to 100, such as 15 or 2.5.')
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), { message: 'Provide at least one setting to change.' });
export type UpdateSettingsBody = z.infer<typeof updateSettingsBody>;

const COLUMNS: Record<keyof SiteSettings, string> = {
  contactEmail: 'contact_email',
  contactPhone: 'contact_phone',
  contactWhatsapp: 'contact_whatsapp',
  contactAddress: 'contact_address',
  staffAlertEmail: 'staff_alert_email',
  hotelReservationsOpen: 'hotel_reservations_open',
  apartmentReservationsOpen: 'apartment_reservations_open',
  primaryCurrency: 'primary_currency',
  lowStockThreshold: 'low_stock_threshold',
  deliveryCharge: 'delivery_charge',
  taxPercent: 'tax_percent'
};
const KEYS = Object.keys(COLUMNS) as (keyof SiteSettings)[];
const sameValue = (key: keyof SiteSettings, before: unknown, after: unknown) =>
  before === after || (/^(delivery|tax)/.test(key) && before !== null && after !== null && Number(before) === Number(after));
/** Contact details are named in the audit trail, but their values are not copied into it. */
const PRIVATE = /^(contact|staff)/;

export async function getAdminSettings() {
  return { ...(await loadSettings()), canSave: await hasSettingsTable(), canSetCharges: await hasPaymentTables(), paystackReady: env.paystack !== null, paystackTest: env.paystack?.isTest ?? false, emailReady: env.email !== null };
}

export async function updateAdminSettings(actor: AuthenticatedAdmin, input: UpdateSettingsBody, ipAddress: string | null) {
  if (!(await hasSettingsTable())) {
    throw new ApiError(503, 'SETTINGS_NOT_READY', 'Settings cannot be saved until migration 0010 is applied to this database.');
  }
  if ((input.deliveryCharge !== undefined || input.taxPercent !== undefined) && !(await hasPaymentTables())) {
    throw new ApiError(503, 'SETTINGS_NOT_READY', 'Delivery and tax cannot be saved until migration 0011 is applied to this database.');
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<Record<string, unknown>>('SELECT * FROM site_settings FOR UPDATE');
    // A switch still following the server configuration counts as changed, so the choice is recorded.
    const changed = KEYS.filter((key) => input[key] !== undefined && !sameValue(key, rows[0][COLUMNS[key]], input[key]));
    if (changed.length) {
      await client.query(
        `UPDATE site_settings SET ${changed.map((key, index) => `${COLUMNS[key]} = $${index + 1}`).join(', ')}`,
        changed.map((key) => input[key])
      );
      await recordAuditLog(
        {
          actorAdminId: actor.id,
          actorLabel: actor.email,
          action: 'settings.updated',
          entityType: 'settings',
          metadata: {
            changed,
            ...Object.fromEntries(changed.filter((key) => !PRIVATE.test(key)).map((key) => [key, { from: rows[0][COLUMNS[key]], to: input[key] }]))
          },
          ipAddress
        },
        client
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  return getAdminSettings();
}
