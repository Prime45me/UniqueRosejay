import { pool } from '../db/client.js';
import { recordReservationNotification } from '../hotels/reservations.js';
import { ApiError } from '../lib/http.js';
import type { ReservationListQuery, ReservationStatus, UpdateReservationBody } from './hotelSchemas.js';
import { auditHotel, hotelTransaction, type Actor } from './hotels.js';

/*
 * Reservation requests for administrators. CONFIRMED records a decision made by staff: the system holds no
 * room inventory, so it cannot check that a room is free.
 */

/** Where a request may go from each status. DECLINED and CANCELLED are final. */
const TRANSITIONS: Record<ReservationStatus, readonly ReservationStatus[]> = {
  REQUESTED: ['IN_REVIEW', 'CONFIRMED', 'DECLINED', 'CANCELLED'],
  IN_REVIEW: ['CONFIRMED', 'DECLINED', 'CANCELLED'],
  CONFIRMED: ['CANCELLED'],
  DECLINED: [],
  CANCELLED: []
};

const COLUMNS = `r.id, r.reference, r.status, r.hotel_id AS "hotelId", r.hotel_name AS "hotelName", r.room_type_name AS "roomTypeName",
  r.check_in::text AS "checkIn", r.check_out::text AS "checkOut", r.guests,
  r.guest_name AS "guestName", r.guest_email AS "guestEmail", r.created_at AS "createdAt"`;

export async function listReservations(q: ReservationListQuery) {
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (value: unknown) => `$${params.push(value)}`;
  if (q.status === 'open') where.push(`r.status IN ('REQUESTED', 'IN_REVIEW')`);
  else if (q.status !== 'all') where.push(`r.status = ${add(q.status)}`);
  if (q.hotelId) where.push(`r.hotel_id = ${add(q.hotelId)}`);
  if (q.from) where.push(`r.check_out >= ${add(q.from)}::date`);
  if (q.to) where.push(`r.check_in <= ${add(q.to)}::date`);
  if (q.q) {
    const term = add(`%${q.q.replace(/[\\%_]/g, '\\$&')}%`);
    where.push(`(${['reference', 'guest_name', 'guest_email', 'guest_phone', 'hotel_name'].map((column) => `r.${column} ILIKE ${term}`).join(' OR ')})`);
  }
  const filter = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = (await pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM hotel_reservations r ${filter}`, params)).rows[0].n;
  const { rows } = await pool.query(
    `SELECT ${COLUMNS} FROM hotel_reservations r ${filter}
      ORDER BY r.created_at DESC, r.id LIMIT ${add(q.pageSize)} OFFSET ${add((q.page - 1) * q.pageSize)}`,
    params
  );
  return { items: rows, meta: { page: q.page, pageSize: q.pageSize, total, totalPages: Math.max(1, Math.ceil(total / q.pageSize)) } };
}

export async function getAdminReservation(id: string) {
  const { rows } = await pool.query(
    `SELECT ${COLUMNS}, r.guest_phone AS "guestPhone", r.special_requests AS "specialRequests", r.internal_notes AS "internalNotes",
            r.updated_at AS "updatedAt"
       FROM hotel_reservations r WHERE r.id = $1`,
    [id]
  );
  const reservation = rows[0];
  if (!reservation) throw ApiError.notFound('Reservation request not found.');
  const [history, outbox] = await Promise.all([
    pool.query(
      `SELECT id::text, status, note, changed_by_label AS "changedBy", created_at AS "createdAt"
         FROM hotel_reservation_status_history WHERE reservation_id = $1 ORDER BY created_at DESC, id DESC`,
      [id]
    ),
    pool.query(
      `SELECT id::text, notification_type AS "notificationType", delivery_status AS "deliveryStatus", created_at AS "createdAt"
         FROM notification_outbox WHERE event_reference = $1 ORDER BY created_at DESC, id DESC`,
      [reservation.reference]
    )
  ]);
  return {
    ...reservation,
    allowedStatuses: TRANSITIONS[reservation.status as ReservationStatus],
    history: history.rows,
    outbox: outbox.rows
  };
}

export async function updateReservation(actor: Actor, id: string, input: UpdateReservationBody) {
  await hotelTransaction(async (client) => {
    const { rows } = await client.query<{ reference: string; status: ReservationStatus; internal_notes: string | null; guest_email: string }>(
      'SELECT reference, status, internal_notes, guest_email FROM hotel_reservations WHERE id = $1 FOR UPDATE',
      [id]
    );
    const current = rows[0];
    if (!current) throw ApiError.notFound('Reservation request not found.');

    if (input.internalNotes !== undefined) {
      const notes = input.internalNotes || null;
      if (notes !== current.internal_notes) {
        await client.query('UPDATE hotel_reservations SET internal_notes = $2 WHERE id = $1', [id, notes]);
        // The text can hold guest details, so the audit log only records that it changed.
        await auditHotel(client, actor, 'reservation.notes_updated', 'hotel_reservation', id, { reference: current.reference, notesPresent: notes !== null });
      }
    }

    if (input.status !== undefined) {
      if (!TRANSITIONS[current.status].includes(input.status)) {
        throw ApiError.conflict(`This request is ${current.status} and cannot be changed to ${input.status}. Reload the page to see its latest status.`);
      }
      await client.query('UPDATE hotel_reservations SET status = $2 WHERE id = $1', [id, input.status]);
      await client.query(
        `INSERT INTO hotel_reservation_status_history (reservation_id, status, note, changed_by_admin_id, changed_by_label)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, input.status, input.note || null, actor.admin.id, actor.admin.email]
      );
      if (input.status !== 'IN_REVIEW') {
        await recordReservationNotification(client, `HOTEL_RESERVATION_${input.status}`, current.reference, current.guest_email);
      }
      await auditHotel(client, actor, 'reservation.status_changed', 'hotel_reservation', id, {
        reference: current.reference,
        before: { status: current.status },
        after: { status: input.status }
      });
    }
  });
  return getAdminReservation(id);
}
