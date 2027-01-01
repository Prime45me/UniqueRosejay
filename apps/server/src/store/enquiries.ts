import { randomBytes } from 'node:crypto';
import { pool } from '../db/client.js';
import { queueEnquiryEmail } from '../emails/outbox.js';
import type { CreateEnquiryBody } from './schemas.js';

function enquiryReference(): string {
  return `URJ-EQ-${randomBytes(4).toString('hex').toUpperCase()}`;
}

export async function createCustomerEnquiry(input: CreateEnquiryBody) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const reference = enquiryReference();
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO customer_enquiries
         (reference, name, email, phone, category, message)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [reference, input.name, input.email, input.phone ?? null, input.category, input.message]
    );
    const enquiryId = rows[0].id;

    await client.query(
      `INSERT INTO notification_outbox
         (notification_type, event_reference, recipient_address, template_id, delivery_status)
       VALUES ('CUSTOMER_ENQUIRY_RECEIVED', $1, $2, 'customer_enquiry_received', 'NOT_CONFIGURED')`,
      [reference, input.email]
    );
    await queueEnquiryEmail(client, reference);
    await client.query('COMMIT');
    return { reference };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
