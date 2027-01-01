import { env } from '../config/env.js';

/*
 * Sends one email through Resend (https://resend.com/docs/api-reference/emails/send-email).
 * Error messages never contain the key, an address or the text of an email.
 */

export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo: string | null;
}

export class EmailError extends Error {
  constructor(
    message: string,
    /** False when sending the same email again cannot help, for example to an invalid address. */
    readonly retry: boolean
  ) {
    super(message);
  }
}

/** Returns Resend's ID for the email. Resend ignores a repeat of the same key for 24 hours, so a retry cannot deliver an email twice. */
export async function sendEmail(email: OutgoingEmail, idempotencyKey: string): Promise<string> {
  if (!env.email) throw new EmailError('Email is not configured.', true);
  let response: Response;
  let body: { id?: unknown; name?: unknown } | null;
  try {
    response = await fetch(`${env.email.apiBase}/emails`, {
      method: 'POST',
      headers: { authorization: `Bearer ${env.email.apiKey}`, 'content-type': 'application/json', 'idempotency-key': idempotencyKey },
      body: JSON.stringify({
        from: env.email.from,
        to: [email.to],
        subject: email.subject,
        html: email.html,
        text: email.text,
        ...(email.replyTo ? { reply_to: email.replyTo } : {})
      }),
      signal: AbortSignal.timeout(15_000)
    });
    body = (await response.json().catch(() => null)) as typeof body;
  } catch {
    throw new EmailError('Resend could not be reached.', true);
  }
  if (response.ok && typeof body?.id === 'string') return body.id;
  const reason = typeof body?.name === 'string' && /^[a-z_]{1,60}$/.test(body.name) ? body.name : 'unknown reason';
  // 400 and 422 describe this one email. Everything else (limits, key, domain, outage) can be put right.
  throw new EmailError(`Resend refused the email (${response.status}, ${reason}).`, response.status !== 400 && response.status !== 422);
}
