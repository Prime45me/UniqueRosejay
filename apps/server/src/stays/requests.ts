import { randomInt } from 'node:crypto';
import type { PoolClient } from 'pg';
import { pool } from '../db/client.js';
import { ApiError } from '../lib/http.js';
import { hashToken, newToken, safeEqualHex } from '../lib/security.js';
import type { StayDivision } from './division.js';
import type { StayRequestBody } from './schemas.js';

/*
 * Reservation requests for Hotels and Apartments.
 *
 * A request asks URJ about a stay. It is never a booking: nothing checks availability, holds anything, quotes a
 * price or takes a payment, and only an administrator can move it to CONFIRMED.
 *
 * Integrity:
 *  - The request, its first history entry and its notification record are written in one transaction.
 *  - Repeating a submission with the same idempotency key returns the first request.
 *  - A partial unique index refuses a second open request by the same person for the same stay, including when
 *    both arrive at once.
 */

const REFERENCE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I

function newReference({ referencePrefix }: StayDivision) {
  let reference: string = referencePrefix;
  for (let i = 0; i < 8; i += 1) reference += REFERENCE_ALPHABET[randomInt(REFERENCE_ALPHABET.length)];
  return reference;
}

export const reservationCookieName = (reference: string) => `urj_stay_${reference}`;

/**
 * Records the event in the shared notification outbox. No email or SMS provider is connected, so it is stored
 * as NOT_CONFIGURED and nothing is sent.
 */
export async function recordStayNotification(client: PoolClient, division: StayDivision, event: string, reference: string, recipient: string) {
  const type = `${division.event}_${event}`;
  await client.query(
    `INSERT INTO notification_outbox (notification_type, event_reference, recipient_address, template_id, delivery_status)
     VALUES ($1, $2, $3, $4, 'NOT_CONFIGURED')`,
    [type, reference, recipient, type.toLowerCase()]
  );
}

export function capacityError(name: string, maxGuests: number) {
  const message = `${name} takes up to ${maxGuests} guest${maxGuests === 1 ? '' : 's'}`;
  return ApiError.badRequest(message, [{ path: 'guests', message }]);
}

/** Returns the request made with this key, giving the caller a fresh access token for it. */
async function replay(client: PoolClient, division: StayDivision, idempotencyKey: string) {
  const accessToken = newToken();
  const { rows } = await client.query<{ reference: string; status: string }>(
    `UPDATE ${division.owner}_reservations SET access_token_hash = $1 WHERE idempotency_key = $2 RETURNING reference, status`,
    [hashToken(accessToken), idempotencyKey]
  );
  return rows[0] ? { ...rows[0], accessToken, replayed: true } : null;
}

/**
 * `resolve` checks and locks what is being asked for, inside the transaction, and returns the columns that
 * describe it. Its keys are column names written in code.
 */
export async function createStayRequest(division: StayDivision, body: StayRequestBody, resolve: (client: PoolClient) => Promise<Record<string, unknown>>) {
  const client = await pool.connect();
  try {
    const earlier = await replay(client, division, body.idempotencyKey);
    if (earlier) return earlier;

    await client.query('BEGIN');
    const reference = newReference(division);
    const accessToken = newToken();
    const email = body.contact.email.toLowerCase();
    const values: Record<string, unknown> = {
      reference,
      access_token_hash: hashToken(accessToken),
      idempotency_key: body.idempotencyKey,
      ...(await resolve(client)),
      check_in: body.checkIn,
      check_out: body.checkOut,
      guests: body.guests,
      guest_name: body.contact.name,
      guest_email: email,
      guest_phone: body.contact.phone,
      special_requests: body.specialRequests ?? null
    };
    const columns = Object.keys(values);
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO ${division.owner}_reservations (${columns.join(', ')}) VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`,
      Object.values(values)
    );
    await client.query(
      `INSERT INTO ${division.owner}_reservation_status_history (reservation_id, status, note, changed_by_label)
       VALUES ($1, 'REQUESTED', 'Request submitted by the guest; nothing confirmed and no payment taken', 'guest')`,
      [rows[0].id]
    );
    await recordStayNotification(client, division, 'RECEIVED', reference, email);
    await client.query('COMMIT');
    return { reference, status: 'REQUESTED', accessToken, replayed: false };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    const { code, constraint } = error as { code?: string; constraint?: string };
    if (code === '23505' && /idempotency|open_duplicate/.test(constraint ?? '')) {
      // The same submission may have arrived twice at once; the first one has been recorded by now.
      const first = await replay(client, division, body.idempotencyKey);
      if (first) return first;
      throw ApiError.conflict('We already have an open request from you for this stay. URJ will reply to that one.', { reason: 'duplicate_request' });
    }
    throw error;
  } finally {
    client.release();
  }
}

/** Shown only to the browser that made the request. Any mismatch is reported as not found. */
export async function readStayRequest(division: StayDivision, reference: string, accessToken: string | undefined) {
  const { owner } = division;
  const { rows } = accessToken
    ? await pool.query(
        `SELECT r.*, r.check_in::text AS check_in, r.check_out::text AS check_out, CASE WHEN l.is_published THEN l.slug END AS listing_slug
           FROM ${owner}_reservations r JOIN ${owner}s l ON l.id = r.${owner}_id
          WHERE r.reference = $1`,
        [reference]
      )
    : { rows: [] };
  const row = rows[0];
  if (!row || !safeEqualHex(row.access_token_hash, hashToken(accessToken!))) throw ApiError.notFound('Reservation request not found');
  return {
    row,
    request: {
      reference: row.reference as string,
      status: row.status as string,
      checkIn: row.check_in as string,
      checkOut: row.check_out as string,
      guests: row.guests as number,
      contact: { name: row.guest_name as string, email: row.guest_email as string, phone: row.guest_phone as string },
      specialRequests: row.special_requests as string | null,
      createdAt: row.created_at as Date
    }
  };
}
