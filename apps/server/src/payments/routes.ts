import { Router } from 'express';
import { ApiError, asyncHandler } from '../lib/http.js';
import { isPaystackSignature } from './paystack.js';
import { settlePayment } from './payments.js';

/** Give this address, on the public website, to Paystack: Settings > API Keys & Webhooks > Webhook URL. */
export const PAYSTACK_WEBHOOK_PATH = '/api/store/payments/paystack/webhook';

export const paystackWebhookRouter = Router();

/**
 * Paystack calls this after a payment or refund. The signature proves who sent it; the result itself is still
 * read back from Paystack. An error answer makes Paystack send the event again later.
 */
paystackWebhookRouter.post(
  '/payments/paystack/webhook',
  asyncHandler(async (req, res) => {
    const { rawBody } = req as { rawBody?: Buffer };
    if (!rawBody || !isPaystackSignature(rawBody, req.headers['x-paystack-signature'])) throw ApiError.unauthorized('Invalid signature');
    const { event, data } = req.body as { event?: string; data?: { reference?: unknown; transaction_reference?: unknown } };
    const reference = event?.startsWith('refund.') ? data?.transaction_reference : data?.reference;
    if (/^(charge|refund)\./.test(event ?? '') && typeof reference === 'string') await settlePayment(reference);
    res.json({ data: { received: true } });
  })
);
