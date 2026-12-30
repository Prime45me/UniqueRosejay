import { randomInt } from 'node:crypto';
import type { PoolClient } from 'pg';
import { pool } from '../db/client.js';
import { ApiError } from '../lib/http.js';
import { hashToken, newToken, safeEqualHex } from '../lib/security.js';
import { reservationsOpen } from './hotels.js';
import type { CreateReservationBody } from './schemas.js';
import { hasHotelTables } from './tables.js';

/*
 * Hotel reservation requests.
 *
 * A request asks URJ about a stay. It is never a booking: nothing checks availability, holds a room, quotes a
 * price or takes a payment, and only an administrator can move it to CONFIRMED.
 *
 * Integrity:
 *  - The request, its first history entry and its notification record are written in one transaction.
 *  - Repeating a submission with the same idempotency key returns the first request.
 *  - A partial unique index refuses a second open request by the same person for the same stay, including when
 *    both arrive at once.
 */

const REFERENCE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I

function newReference() {
  let suffix = '';
  for (let i = 0; i < 8; i += 1) suffix += REFERENCE_ALPHABET[randomInt(REFERENCE_ALPHABET.length)];
  return `URJ-HR-${suffix}`;
}

export const reservationCookieName = (reference: string) => `urj_stay_${reference}`;

export async function assertReservationsOpen() {
  if (!reservationsOpen() || !(await hasHotelTables())) {
    throw new ApiError(403, 'RESERVATIONS_CLOSED', 'Reservation requests are not open yet. Please send an enquiry instead.');
  }
}

/**
 * Records the event in the shared notification outbox. No email or SMS provider is connected, so it is stored
 * as NOT_CONFIGURED and nothing is sent.
 */
export async function recordReservationNotification(client: PoolClient, type: string, reference: string, recipient: string) {
  await client.query(
    `INSERT INTO notification_outbox (notification_type, event_reference, recipient_address, template_id, delivery_status)
     VALUES ($1, $2, $3, $4, 'NOT_CONFIGURED')`,
    [type, reference, recipient, type.toLowerCase()]
  );
}

/** Returns the request made with this key, giving the caller a fresh access token for it. */
async function replay(client: PoolClient, idempotencyKey: string) {
  const accessToken = newToken();
  const { rows } = await client.query<{ reference: string; status: string }>(
    'UPDATE hotel_reservations SET access_token_hash = $1 WHERE idempotency_key = $2 RETURNING reference, status',
    [hashToken(accessToken), idempotencyKey]
  );
  return rows[0] ? { ...rows[0], accessToken, replayed: true } : null;
}

export async function createReservation(body: CreateReservationBody) {
  const client = await pool.connect();
  try {
    const earlier = await replay(client, body.idempotencyKey);
    if (earlier) return earlier;

    await client.query('BEGIN');
    // Share locks keep the hotel published and the category active until the request is recorded.
    const hotel = (
      await client.query<{ id: string; name: string }>('SELECT id, name FROM hotels WHERE slug = $1 AND is_published FOR SHARE', [body.hotelSlug])
    ).rows[0];
    if (!hotel) throw ApiError.notFound('This hotel is not available');

    let room: { id: string; name: string; max_guests: number | null } | undefined;
    if (body.roomTypeId) {
      room = (
        await client.query<{ id: string; name: string; max_guests: number | null }>(
          'SELECT id, name, max_guests FROM hotel_room_types WHERE id = $1 AND hotel_id = $2 AND is_active FOR SHARE',
          [body.roomTypeId, hotel.id]
        )
      ).rows[0];
      if (!room) {
        throw ApiError.badRequest('This accommodation option is no longer offered. Please choose another.', [
          { path: 'roomTypeId', message: 'This option is no longer offered' }
        ]);
      }
      if (room.max_guests !== null && body.guests > room.max_guests) {
        const message = `${room.name} takes up to ${room.max_guests} guest${room.max_guests === 1 ? '' : 's'}`;
        throw ApiError.badRequest(message, [{ path: 'guests', message }]);
      }
    }

    const reference = newReference();
    const accessToken = newToken();
    const email = body.contact.email.toLowerCase();
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO hotel_reservations
         (reference, access_token_hash, idempotency_key, hotel_id, room_type_id, hotel_name, room_type_name,
          check_in, check_out, guests, guest_name, guest_email, guest_phone, special_requests)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING id`,
      [
        reference,
        hashToken(accessToken),
        body.idempotencyKey,
        hotel.id,
        room?.id ?? null,
        hotel.name,
        room?.name ?? null,
        body.checkIn,
        body.checkOut,
        body.guests,
        body.contact.name,
        email,
        body.contact.phone,
        body.specialRequests ?? null
      ]
    );
    await client.query(
      `INSERT INTO hotel_reservation_status_history (reservation_id, status, note, changed_by_label)
       VALUES ($1, 'REQUESTED', 'Request submitted by the guest; nothing confirmed and no payment taken', 'guest')`,
      [rows[0].id]
    );
    await recordReservationNotification(client, 'HOTEL_RESERVATION_RECEIVED', reference, email);
    await client.query('COMMIT');
    return { reference, status: 'REQUESTED', accessToken, replayed: false };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    const { code, constraint } = error as { code?: string; constraint?: string };
    if (code === '23505' && /idempotency|open_duplicate/.test(constraint ?? '')) {
      // The same submission may have arrived twice at once; the first one has been recorded by now.
      const first = await replay(client, body.idempotencyKey);
      if (first) return first;
      throw ApiError.conflict('We already have an open request from you for this stay. URJ will reply to that one.', { reason: 'duplicate_request' });
    }
    throw error;
  } finally {
    client.release();
  }
}

/** Shown only to the browser that made the request. Any mismatch is reported as not found. */
export async function getReservation(reference: string, accessToken: string | undefined) {
  if (!accessToken || !(await hasHotelTables())) throw ApiError.notFound('Reservation request not found');
  const { rows } = await pool.query(
    `SELECT r.access_token_hash, r.reference, r.status, r.hotel_name, r.room_type_name, r.check_in::text, r.check_out::text,
            r.guests, r.guest_name, r.guest_email, r.guest_phone, r.special_requests, r.created_at,
            CASE WHEN h.is_published THEN h.slug END AS hotel_slug
       FROM hotel_reservations r JOIN hotels h ON h.id = r.hotel_id
      WHERE r.reference = $1`,
    [reference]
  );
  const row = rows[0];
  if (!row || !safeEqualHex(row.access_token_hash, hashToken(accessToken))) throw ApiError.notFound('Reservation request not found');
  return {
    reference: row.reference,
    status: row.status,
    hotel: { name: row.hotel_name, slug: row.hotel_slug },
    roomType: row.room_type_name,
    checkIn: row.check_in,
    checkOut: row.check_out,
    guests: row.guests,
    contact: { name: row.guest_name, email: row.guest_email, phone: row.guest_phone },
    specialRequests: row.special_requests,
    createdAt: row.created_at
  };
}
