import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';

/*
 * The two Paystack endpoints the Store uses: start a transaction and verify it. Customers pay on Paystack's own
 * page, so card and mobile money details never reach this server. Amounts are in subunits (pesewas for GHS).
 */

export interface PaystackTransaction {
  id: number | string;
  reference: string;
  /** success, failed, abandoned, ongoing, pending, processing, queued or reversed. */
  status: string;
  amount: number;
  currency: string;
  channel: string | null;
  paid_at: string | null;
  domain: string;
}

/** The provider could not be reached or gave no usable answer. Never proof that a payment failed. */
export class PaystackError extends Error {}

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<{ status: number; data: T | null; message: string }> {
  if (!env.paystack) throw new PaystackError('Paystack is not configured');
  let response: Response;
  let json: { status?: boolean; message?: string; data?: T } | null;
  try {
    response = await fetch(env.paystack.apiBase + path, {
      method,
      headers: { authorization: `Bearer ${env.paystack.secretKey}`, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(8000)
    });
    json = (await response.json()) as typeof json;
  } catch (error) {
    throw new PaystackError(`Paystack could not be reached (${(error as Error).name})`);
  }
  return { status: response.status, data: response.ok && json?.status ? json.data ?? null : null, message: String(json?.message ?? '').slice(0, 200) };
}

export async function initializeTransaction(input: {
  reference: string;
  email: string;
  amount: number;
  currency: string;
  callbackUrl: string;
  orderReference: string;
}): Promise<string> {
  const { status, data, message } = await call<{ authorization_url?: string }>('POST', '/transaction/initialize', {
    reference: input.reference,
    email: input.email,
    amount: String(input.amount),
    currency: input.currency,
    callback_url: input.callbackUrl,
    metadata: { order_reference: input.orderReference, cancel_action: input.callbackUrl }
  });
  const url = data?.authorization_url;
  if (!url || !/^https?:\/\//.test(url)) throw new PaystackError(`Paystack refused to start a payment (${status}): ${message}`);
  return url;
}

/** Null when Paystack does not know the reference. */
export async function verifyTransaction(reference: string): Promise<PaystackTransaction | null> {
  const { status, data, message } = await call<PaystackTransaction>('GET', `/transaction/verify/${encodeURIComponent(reference)}`);
  if (data) return data;
  if (status === 404 || (status === 400 && /not found/i.test(message))) return null;
  throw new PaystackError(`Paystack could not verify a payment (${status}): ${message}`);
}

/** Webhooks are signed with the secret key over the exact bytes received. */
export function isPaystackSignature(rawBody: Buffer, signature: unknown): boolean {
  if (!env.paystack || typeof signature !== 'string' || !/^[0-9a-f]{128}$/i.test(signature)) return false;
  return timingSafeEqual(createHmac('sha512', env.paystack.secretKey).update(rawBody).digest(), Buffer.from(signature, 'hex'));
}
