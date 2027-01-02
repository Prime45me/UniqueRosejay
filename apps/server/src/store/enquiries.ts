import { randomBytes } from 'node:crypto';
import { pool } from '../db/client.js';
import { queueEnquiryEmails } from '../emails/outbox.js';
import type { CreateEnquiryBody } from './schemas.js';

function enquiryReference(): string {
  return `URJ-EQ-${randomBytes(4).toString('hex').toUpperCase()}`;
}

export async function createCustomerEnquiry(input: CreateEnquiryBody) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const reference = enquiryReference();
    await client.query(
      `INSERT INTO customer_enquiries
         (reference, name, email, phone, category, message)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [reference, input.name, input.email, input.phone ?? null, input.category, input.message]
    );
    await queueEnquiryEmails(client, reference, input.email);
    await client.query('COMMIT');
    return { reference };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
