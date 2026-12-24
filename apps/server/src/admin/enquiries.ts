import type { PoolClient } from 'pg';
import { pool } from '../db/client.js';
import { ApiError } from '../lib/http.js';
import type { AuthenticatedAdmin } from './auth.js';
import { recordAuditLog } from './audit.js';
import type { AdminEnquiryListQuery, UpdateEnquiryBody } from './storeOpsSchemas.js';

export async function listAdminEnquiries(q: AdminEnquiryListQuery) {
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };
  if (q.status !== 'all') where.push(`status = ${add(q.status)}`);
  if (q.q) {
    const term = `%${q.q}%`;
    const p1 = add(term);
    const p2 = add(term);
    const p3 = add(term);
    const p4 = add(term);
    where.push(`(reference ILIKE ${p1} ESCAPE '\\' OR name ILIKE ${p2} ESCAPE '\\' OR email ILIKE ${p3} ESCAPE '\\' OR message ILIKE ${p4} ESCAPE '\\')`);
  }
  const filterSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const limit = add(q.pageSize);
  const offset = add((q.page - 1) * q.pageSize);
  const { rows } = await pool.query<{
    id: string; reference: string; name: string; email: string; phone: string | null;
    category: string; message: string; status: string; created_at: Date; updated_at: Date; total: number;
  }>(
    `SELECT id, reference, name, email, phone, category, message, status, created_at, updated_at,
            count(*) OVER ()::int AS total
       FROM customer_enquiries
       ${filterSql}
       ORDER BY created_at DESC
       LIMIT ${limit} OFFSET ${offset}`,
    params
  );
  return {
    items: rows.map((r) => ({
      id: r.id,
      reference: r.reference,
      name: r.name,
      email: r.email,
      phone: r.phone,
      category: r.category,
      messagePreview: r.message.length > 160 ? `${r.message.slice(0, 157)}...` : r.message,
      status: r.status,
      createdAt: r.created_at.toISOString(),
      updatedAt: r.updated_at.toISOString()
    })),
    meta: {
      page: q.page,
      pageSize: q.pageSize,
      total: rows[0]?.total ?? 0,
      totalPages: Math.max(1, Math.ceil((rows[0]?.total ?? 0) / q.pageSize))
    }
  };
}

export async function listAdminNotificationOutbox() {
  const { rows } = await pool.query<{
    id: string; notification_type: string; event_reference: string; recipient_address: string | null;
    template_id: string; delivery_status: string; attempt_count: number; failure_message: string | null;
    created_at: Date; updated_at: Date; delivered_at: Date | null;
  }>(
    `SELECT id::text, notification_type, event_reference, recipient_address, template_id, delivery_status,
            attempt_count, failure_message, created_at, updated_at, delivered_at
       FROM notification_outbox
       ORDER BY created_at DESC, id DESC
       LIMIT 100`
  );
  return rows.map((n) => ({
    id: n.id,
    notificationType: n.notification_type,
    eventReference: n.event_reference,
    recipientAddress: n.recipient_address,
    templateId: n.template_id,
    deliveryStatus: n.delivery_status,
    attemptCount: n.attempt_count,
    failureMessage: n.failure_message,
    createdAt: n.created_at.toISOString(),
    updatedAt: n.updated_at.toISOString(),
    deliveredAt: n.delivered_at?.toISOString() ?? null
  }));
}

export async function getAdminEnquiry(id: string) {
  const { rows } = await pool.query<{
    id: string; reference: string; name: string; email: string; phone: string | null;
    category: string; message: string; status: string; internal_notes: string | null;
    created_at: Date; updated_at: Date;
  }>(
    `SELECT id, reference, name, email, phone, category, message, status, internal_notes, created_at, updated_at
       FROM customer_enquiries WHERE id = $1`,
    [id]
  );
  const enquiry = rows[0];
  if (!enquiry) throw ApiError.notFound('Enquiry not found.');
  const [historyRes, outboxRes] = await Promise.all([
    pool.query<{ id: string; status: string; note: string | null; changed_by_label: string; created_at: Date }>(
      `SELECT id::text, status, note, changed_by_label, created_at
         FROM customer_enquiry_status_history
         WHERE enquiry_id = $1
         ORDER BY created_at DESC, id DESC`,
      [id]
    ),
    pool.query<{
      id: string; notification_type: string; event_reference: string; recipient_address: string | null;
      template_id: string; delivery_status: string; attempt_count: number; failure_message: string | null;
      created_at: Date; updated_at: Date; delivered_at: Date | null;
    }>(
      `SELECT id::text, notification_type, event_reference, recipient_address, template_id, delivery_status,
              attempt_count, failure_message, created_at, updated_at, delivered_at
         FROM notification_outbox
         WHERE event_reference = $1
         ORDER BY created_at DESC, id DESC`,
      [enquiry.reference]
    )
  ]);
  return {
    id: enquiry.id,
    reference: enquiry.reference,
    name: enquiry.name,
    email: enquiry.email,
    phone: enquiry.phone,
    category: enquiry.category,
    message: enquiry.message,
    status: enquiry.status,
    internalNotes: enquiry.internal_notes,
    createdAt: enquiry.created_at.toISOString(),
    updatedAt: enquiry.updated_at.toISOString(),
    history: historyRes.rows.map((h) => ({
      id: h.id,
      status: h.status,
      note: h.note,
      changedBy: h.changed_by_label,
      createdAt: h.created_at.toISOString()
    })),
    outbox: outboxRes.rows.map((n) => ({
      id: n.id,
      notificationType: n.notification_type,
      eventReference: n.event_reference,
      recipientAddress: n.recipient_address,
      templateId: n.template_id,
      deliveryStatus: n.delivery_status,
      attemptCount: n.attempt_count,
      failureMessage: n.failure_message,
      createdAt: n.created_at.toISOString(),
      updatedAt: n.updated_at.toISOString(),
      deliveredAt: n.delivered_at?.toISOString() ?? null
    }))
  };
}

export async function updateAdminEnquiry(
  actor: AuthenticatedAdmin,
  id: string,
  input: UpdateEnquiryBody,
  ipAddress: string | null
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{
      id: string; reference: string; status: string; internal_notes: string | null;
    }>('SELECT id, reference, status, internal_notes FROM customer_enquiries WHERE id = $1 FOR UPDATE', [id]);
    const enquiry = rows[0];
    if (!enquiry) throw ApiError.notFound('Enquiry not found.');
    const nextStatus = input.status ?? enquiry.status;
    const nextNotes = input.internalNotes !== undefined ? input.internalNotes : enquiry.internal_notes;
    let changed = false;
    if (nextStatus !== enquiry.status || nextNotes !== enquiry.internal_notes) {
      await client.query(
        'UPDATE customer_enquiries SET status = $2, internal_notes = $3 WHERE id = $1',
        [id, nextStatus, nextNotes]
      );
      changed = true;
    }
    if (input.status !== undefined && input.status !== enquiry.status) {
      await client.query(
        `INSERT INTO customer_enquiry_status_history
           (enquiry_id, status, note, changed_by_admin_id, changed_by_label)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, input.status, input.internalNotes !== undefined ? null : null, actor.id, actor.email]
      );
    }
    if (changed) {
      await recordAuditLog({
        actorAdminId: actor.id,
        actorLabel: actor.email,
        action: 'enquiry.updated',
        entityType: 'customer_enquiry',
        entityId: id,
        metadata: {
          reference: enquiry.reference,
          beforeStatus: enquiry.status,
          afterStatus: nextStatus,
          internalNotesPresent: nextNotes !== null
        },
        ipAddress
      }, client);
    }
    const updated = await getAdminEnquiryForClient(id, client);
    await client.query('COMMIT');
    return updated;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function getAdminEnquiryForClient(id: string, client: PoolClient) {
  const { rows } = await client.query<{
    id: string; reference: string; name: string; email: string; phone: string | null;
    category: string; message: string; status: string; internal_notes: string | null;
    created_at: Date; updated_at: Date;
  }>(
    `SELECT id, reference, name, email, phone, category, message, status, internal_notes, created_at, updated_at
       FROM customer_enquiries WHERE id = $1`,
    [id]
  );
  const enquiry = rows[0];
  if (!enquiry) throw ApiError.notFound('Enquiry not found.');
  const [historyRes, outboxRes] = await Promise.all([
    client.query<{ id: string; status: string; note: string | null; changed_by_label: string; created_at: Date }>(
      `SELECT id::text, status, note, changed_by_label, created_at
         FROM customer_enquiry_status_history WHERE enquiry_id = $1
         ORDER BY created_at DESC, id DESC`,
      [id]
    ),
    client.query<{
      id: string; notification_type: string; event_reference: string; recipient_address: string | null;
      template_id: string; delivery_status: string; attempt_count: number; failure_message: string | null;
      created_at: Date; updated_at: Date; delivered_at: Date | null;
    }>(
      `SELECT id::text, notification_type, event_reference, recipient_address, template_id, delivery_status,
              attempt_count, failure_message, created_at, updated_at, delivered_at
         FROM notification_outbox WHERE event_reference = $1
         ORDER BY created_at DESC, id DESC`,
      [enquiry.reference]
    )
  ]);
  return {
    id: enquiry.id,
    reference: enquiry.reference,
    name: enquiry.name,
    email: enquiry.email,
    phone: enquiry.phone,
    category: enquiry.category,
    message: enquiry.message,
    status: enquiry.status,
    internalNotes: enquiry.internal_notes,
    createdAt: enquiry.created_at.toISOString(),
    updatedAt: enquiry.updated_at.toISOString(),
    history: historyRes.rows.map((h) => ({
      id: h.id, status: h.status, note: h.note, changedBy: h.changed_by_label, createdAt: h.created_at.toISOString()
    })),
    outbox: outboxRes.rows.map((n) => ({
      id: n.id,
      notificationType: n.notification_type,
      eventReference: n.event_reference,
      recipientAddress: n.recipient_address,
      templateId: n.template_id,
      deliveryStatus: n.delivery_status,
      attemptCount: n.attempt_count,
      failureMessage: n.failure_message,
      createdAt: n.created_at.toISOString(),
      updatedAt: n.updated_at.toISOString(),
      deliveredAt: n.delivered_at?.toISOString() ?? null
    }))
  };
}
