import { env } from '../config/env.js';
import { pool } from '../db/client.js';
import { queueStayEmails } from '../emails/outbox.js';
import type { StayEvent } from '../emails/templates.js';
import { ApiError } from '../lib/http.js';
import type { StayDivision } from '../stays/division.js';
import type { ReservationListQuery, ReservationStatus, UpdateReservationBody } from './staySchemas.js';
import { auditStay, stayTransaction, type Actor } from './stayTools.js';

/*
 * Reservation requests for administrators. CONFIRMED records a decision made by staff: the system holds no
 * room or apartment inventory, so it cannot check that one is free.
 */

/** Where a request may go from each status. DECLINED and CANCELLED are final. */
const TRANSITIONS: Record<ReservationStatus, readonly ReservationStatus[]> = {
  REQUESTED: ['IN_REVIEW', 'CONFIRMED', 'DECLINED', 'CANCELLED'],
  IN_REVIEW: ['CONFIRMED', 'DECLINED', 'CANCELLED'],
  CONFIRMED: ['CANCELLED'],
  DECLINED: [],
  CANCELLED: []
};

/** `extraColumns` are what only one division records. `auditPrefix` starts its audit actions. */
export function createStayRequestAdmin(division: StayDivision, { auditPrefix, extraColumns = '' }: { auditPrefix: string; extraColumns?: string }) {
  const { owner } = division;
  const table = `${owner}_reservations`;
  const entity = `${owner}_reservation`;
  const columns = `r.id, r.reference, r.status, r.${owner}_id AS "${owner}Id", r.${owner}_name AS "${owner}Name", ${extraColumns}
    r.check_in::text AS "checkIn", r.check_out::text AS "checkOut", r.guests,
    r.guest_name AS "guestName", r.guest_email AS "guestEmail", r.created_at AS "createdAt"`;

  const get = async (id: string) => {
    const { rows } = await pool.query(
      `SELECT ${columns}, r.guest_phone AS "guestPhone", r.special_requests AS "specialRequests", r.internal_notes AS "internalNotes",
              r.updated_at AS "updatedAt"
         FROM ${table} r WHERE r.id = $1`,
      [id]
    );
    const reservation = rows[0];
    if (!reservation) throw ApiError.notFound('Reservation request not found.');
    const [history, outbox] = await Promise.all([
      pool.query(
        `SELECT id::text, status, note, changed_by_label AS "changedBy", created_at AS "createdAt"
           FROM ${owner}_reservation_status_history WHERE reservation_id = $1 ORDER BY created_at DESC, id DESC`,
        [id]
      ),
      pool.query(
        `SELECT id::text, notification_type AS "notificationType", delivery_status AS "deliveryStatus",
                failure_message AS "failure", coalesce(delivered_at, created_at) AS "createdAt"
           FROM notification_outbox WHERE event_reference = $1 ORDER BY id DESC`,
        [reservation.reference]
      )
    ]);
    return {
      ...reservation,
      allowedStatuses: TRANSITIONS[reservation.status as ReservationStatus],
      history: history.rows,
      outbox: outbox.rows,
      emailReady: env.email !== null
    };
  };

  return {
    get,

    async list(q: ReservationListQuery) {
      const where: string[] = [];
      const params: unknown[] = [];
      const add = (value: unknown) => `$${params.push(value)}`;
      const ownerId = owner === 'hotel' ? q.hotelId : q.apartmentId;
      if (q.status === 'open') where.push(`r.status IN ('REQUESTED', 'IN_REVIEW')`);
      else if (q.status !== 'all') where.push(`r.status = ${add(q.status)}`);
      if (ownerId) where.push(`r.${owner}_id = ${add(ownerId)}`);
      if (q.from) where.push(`r.check_out >= ${add(q.from)}::date`);
      if (q.to) where.push(`r.check_in <= ${add(q.to)}::date`);
      if (q.q) {
        const term = add(`%${q.q.replace(/[\\%_]/g, '\\$&')}%`);
        where.push(`(${['reference', 'guest_name', 'guest_email', 'guest_phone', `${owner}_name`].map((column) => `r.${column} ILIKE ${term}`).join(' OR ')})`);
      }
      const filter = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const total = (await pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table} r ${filter}`, params)).rows[0].n;
      const { rows } = await pool.query(
        `SELECT ${columns} FROM ${table} r ${filter}
          ORDER BY r.created_at DESC, r.id LIMIT ${add(q.pageSize)} OFFSET ${add((q.page - 1) * q.pageSize)}`,
        params
      );
      return { items: rows, meta: { page: q.page, pageSize: q.pageSize, total, totalPages: Math.max(1, Math.ceil(total / q.pageSize)) } };
    },

    async update(actor: Actor, id: string, input: UpdateReservationBody) {
      await stayTransaction(division, async (client) => {
        const { rows } = await client.query<{ reference: string; status: ReservationStatus; internal_notes: string | null; guest_email: string }>(
          `SELECT reference, status, internal_notes, guest_email FROM ${table} WHERE id = $1 FOR UPDATE`,
          [id]
        );
        const current = rows[0];
        if (!current) throw ApiError.notFound('Reservation request not found.');

        if (input.internalNotes !== undefined) {
          const notes = input.internalNotes || null;
          if (notes !== current.internal_notes) {
            await client.query(`UPDATE ${table} SET internal_notes = $2 WHERE id = $1`, [id, notes]);
            // The text can hold guest details, so the audit log only records that it changed.
            await auditStay(client, actor, `${auditPrefix}.notes_updated`, entity, id, { reference: current.reference, notesPresent: notes !== null });
          }
        }

        if (input.status !== undefined) {
          if (!TRANSITIONS[current.status].includes(input.status)) {
            throw ApiError.conflict(`This request is ${current.status} and cannot be changed to ${input.status}. Reload the page to see its latest status.`);
          }
          await client.query(`UPDATE ${table} SET status = $2 WHERE id = $1`, [id, input.status]);
          await client.query(
            `INSERT INTO ${owner}_reservation_status_history (reservation_id, status, note, changed_by_admin_id, changed_by_label)
             VALUES ($1, $2, $3, $4, $5)`,
            [id, input.status, input.note || null, actor.admin.id, actor.admin.email]
          );
          if (input.status !== 'IN_REVIEW') await queueStayEmails(client, division, input.status as StayEvent, current.reference, current.guest_email);
          await auditStay(client, actor, `${auditPrefix}.status_changed`, entity, id, {
            reference: current.reference,
            before: { status: current.status },
            after: { status: input.status }
          });
        }
      });
      return get(id);
    }
  };
}
