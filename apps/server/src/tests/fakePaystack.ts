import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

/*
 * Local stand-in for the two Paystack endpoints the API uses, following the public API reference.
 * It proves our requests, checks and error handling, not Paystack itself.
 */
export const FAKE_SECRET = 'sk_test_fake';

export async function startFakePaystack() {
  const transactions = new Map<string, Record<string, any>>();
  const state = { down: false, initialized: 0 };
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const json = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (state.down) return json(503, { status: false, message: 'Service unavailable' });
    if (req.headers.authorization !== `Bearer ${FAKE_SECRET}`) return json(401, { status: false, message: 'Invalid key' });
    if (req.method === 'POST' && req.url === '/transaction/initialize') {
      const body = JSON.parse(Buffer.concat(chunks).toString());
      if (transactions.has(body.reference)) return json(400, { status: false, message: 'Duplicate Transaction Reference' });
      state.initialized += 1;
      transactions.set(body.reference, { ...body, id: 1000 + state.initialized, status: 'abandoned', amount: Number(body.amount), channel: null, paid_at: null, domain: 'test' });
      return json(200, { status: true, message: 'Authorization URL created', data: { authorization_url: `https://checkout.example.invalid/${body.reference}`, access_code: 'x', reference: body.reference } });
    }
    const reference = decodeURIComponent(/^\/transaction\/verify\/(.+)$/.exec(req.url ?? '')?.[1] ?? '');
    const found = transactions.get(reference);
    if (req.method === 'GET' && found) return json(200, { status: true, message: 'Verification successful', data: found });
    return json(404, { status: false, message: 'Transaction reference not found' });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return {
    origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    state,
    transactions,
    pay: (reference: string, change: Record<string, unknown> = {}) =>
      Object.assign(transactions.get(reference)!, { status: 'success', channel: 'mobile_money', paid_at: new Date().toISOString(), ...change }),
    sign: (body: string, secret = FAKE_SECRET) => createHmac('sha512', secret).update(body).digest('hex'),
    stop: () => new Promise<void>((done) => server.close(() => done()))
  };
}
