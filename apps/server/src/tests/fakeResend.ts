import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

/* Local stand-in for Resend's send endpoint. It proves our requests and error handling, not Resend itself. */
export const FAKE_RESEND_KEY = 're_fake';

export async function startFakeResend() {
  const inbox: { key: string; from: string; to: string[]; subject: string; html: string; text: string; reply_to?: string }[] = [];
  const state: { refuse: { status: number; name: string } | null; requests: number } = { refuse: null, requests: 0 };
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const json = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    state.requests += 1;
    if (state.refuse) return json(state.refuse.status, { statusCode: state.refuse.status, name: state.refuse.name, message: `Refused for ${FAKE_RESEND_KEY}` });
    if (req.headers.authorization !== `Bearer ${FAKE_RESEND_KEY}`) return json(403, { name: 'invalid_api_key' });
    if (req.method !== 'POST' || req.url !== '/emails') return json(404, { name: 'not_found' });
    const key = String(req.headers['idempotency-key']);
    if (!inbox.some((email) => email.key === key)) inbox.push({ key, ...JSON.parse(Buffer.concat(chunks).toString()) });
    return json(200, { id: `email-${key}` });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return {
    origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    state,
    inbox,
    stop: () => new Promise<void>((done) => server.close(() => done()))
  };
}
