import { pool } from '../db/client.js';
import { getApartmentCounts } from './apartments.js';
import type { AuthenticatedAdmin } from './auth.js';
import { getHotelCounts } from './hotels.js';
import { hasPermission } from './permissions.js';

/*
 * The notification bell. It reads the events already recorded in notification_outbox, so it works whether or
 * not an email could be sent. Limited to the areas this administrator may read; carries no customer details.
 */

/** A received or paid order records a customer and a staff email. Only the staff one is listed, so it shows once. */
const ORDER_EVENTS = ['STAFF_ORDER_RECEIVED', 'STAFF_ORDER_PAID', 'STAFF_PAYMENT_CHECK', 'ORDER_CANCELLED', 'ORDER_NOT_PAID'];
const ENQUIRY_EVENTS = ['CUSTOMER_ENQUIRY_RECEIVED'];
const stayEvents = (division: 'HOTEL' | 'APARTMENT') => ['RECEIVED', 'CONFIRMED', 'DECLINED', 'CANCELLED'].map((event) => `${division}_RESERVATION_${event}`);

/** Where each kind of record opens. Orders open by reference, everything else by ID. Table names come only from here. */
const RECORDS = [
  { prefix: 'CUSTOMER_ENQUIRY_', table: 'customer_enquiries', path: '/admin/enquiries' },
  { prefix: 'HOTEL_', table: 'hotel_reservations', path: '/admin/hotels/reservations' },
  { prefix: 'APARTMENT_', table: 'apartment_reservations', path: '/admin/apartments/reservations' }
] as const;

async function listEvents(types: string[]) {
  if (!types.length) return [];
  const { rows } = await pool.query<{ id: string; type: string; reference: string; created_at: Date; email_failed: boolean }>(
    `SELECT n.id::text, n.notification_type AS type, n.event_reference AS reference, n.created_at,
            EXISTS (SELECT 1 FROM notification_outbox f
                     WHERE f.event_reference = n.event_reference AND f.delivery_status = 'FAILED'
                       AND replace(f.notification_type, 'STAFF_', '') = replace(n.notification_type, 'STAFF_', '')) AS email_failed
       FROM notification_outbox n WHERE n.notification_type = ANY($1) ORDER BY n.id DESC LIMIT 20`,
    [types]
  );
  const links = new Map<string, string>();
  await Promise.all(
    RECORDS.map(async ({ prefix, table, path }) => {
      const references = rows.filter((row) => row.type.startsWith(prefix)).map((row) => row.reference);
      if (!references.length) return;
      const found = await pool.query<{ id: string; reference: string }>(`SELECT id, reference FROM ${table} WHERE reference = ANY($1)`, [references]);
      for (const row of found.rows) links.set(row.reference, `${path}/${row.id}`);
    })
  );
  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    reference: row.reference,
    href: ORDER_EVENTS.includes(row.type) ? `/admin/store/orders/${encodeURIComponent(row.reference)}` : (links.get(row.reference) ?? null),
    emailFailed: row.email_failed,
    createdAt: row.created_at.toISOString()
  }));
}

export async function getAdminNotifications(actor: AuthenticatedAdmin) {
  const mayReadOrders = hasPermission(actor.role, 'orders:read');
  const [hotels, apartments, store] = await Promise.all([
    hasPermission(actor.role, 'hotels:read') ? getHotelCounts() : null,
    hasPermission(actor.role, 'apartments:read') ? getApartmentCounts() : null,
    mayReadOrders
      ? pool.query<{ enquiries: number; orders: number }>(
          `SELECT (SELECT count(*)::int FROM customer_enquiries WHERE status = 'NEW') AS enquiries,
                  (SELECT count(*)::int FROM orders WHERE status = 'PENDING_REVIEW' AND payment_status <> 'AWAITING_PAYMENT') AS orders`
        )
      : null
  ]);
  return {
    newOrders: store?.rows[0].orders ?? 0,
    newReservationRequests: hotels?.newRequests ?? 0,
    newApartmentRequests: apartments?.newRequests ?? 0,
    newEnquiries: store?.rows[0].enquiries ?? 0,
    // Counts are null where the tables do not exist yet.
    events: await listEvents([...(mayReadOrders ? [...ORDER_EVENTS, ...ENQUIRY_EVENTS] : []), ...(hotels ? stayEvents('HOTEL') : []), ...(apartments ? stayEvents('APARTMENT') : [])])
  };
}
