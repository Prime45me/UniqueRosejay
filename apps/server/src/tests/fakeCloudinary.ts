import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';

/*
 * Local stand-in for the four Cloudinary endpoints the API uses, following the public API reference:
 * signed upload, destroy, Admin API listing (one item per page, to exercise paging) and delivery.
 * It proves our request format, error handling and clean-up, not Cloudinary itself.
 */
export const FAKE_CLOUD = { name: 'urj-test-cloud', key: 'test-key', secret: 'test-secret-value', folder: 'urj/products' };

export async function startFakeCloudinary() {
  const files = new Map<string, { bytes: Buffer; format: string; createdAt: string }>();
  const state = { mode: 'ok' as 'ok' | 'down' | 'renamed' | 'reject', unauthorised: 0 };
  const expectedAuth = `Basic ${Buffer.from(`${FAKE_CLOUD.key}:${FAKE_CLOUD.secret}`).toString('base64')}`;

  const readForm = async (req: IncomingMessage) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    return new Response(new Uint8Array(Buffer.concat(chunks)), { headers: { 'content-type': req.headers['content-type'] ?? '' } }).formData();
  };

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const json = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    const api = `/v1_1/${FAKE_CLOUD.name}/`;
    const delivery = `/${FAKE_CLOUD.name}/image/upload/`;
    if (state.mode === 'down') return json(500, { error: { message: 'temporarily unavailable' } });

    if (url.pathname.startsWith(delivery)) {
      // Like a real account that optimises by default: only fl_original returns the stored file unchanged.
      const path = decodeURIComponent(url.pathname.slice(delivery.length));
      const original = path.startsWith('fl_original/');
      const [, id, format] = /^(.+)\.(\w+)$/.exec(original ? path.slice('fl_original/'.length) : path) ?? [];
      const file = files.get(id);
      if (!file || file.format !== format) return json(404, { error: { message: 'not found' } });
      res.writeHead(200, { 'content-type': 'image/x-not-trusted' });
      return res.end(original ? file.bytes : Buffer.from('recompressed'));
    }
    if (!url.pathname.startsWith(api)) return json(404, { error: { message: 'unknown path' } });
    if (req.headers.authorization !== expectedAuth) {
      state.unauthorised += 1;
      return json(401, { error: { message: 'Invalid credentials' } });
    }
    const action = url.pathname.slice(api.length);
    if (req.method === 'POST' && action === 'image/upload') {
      const form = await readForm(req);
      if (state.mode === 'reject') return json(400, { error: { message: 'Invalid image file' } });
      const file = form.get('file') as File;
      const format = file.name.slice(file.name.lastIndexOf('.') + 1);
      const id = String(form.get('public_id'));
      files.set(id, { bytes: Buffer.from(await file.arrayBuffer()), format, createdAt: new Date().toISOString() });
      return json(200, { public_id: state.mode === 'renamed' ? `other/${id}` : id, format, bytes: file.size });
    }
    if (req.method === 'POST' && action === 'image/destroy') {
      const removed = files.delete(String((await readForm(req)).get('public_id')));
      return json(200, { result: removed ? 'ok' : 'not found' });
    }
    if (req.method === 'GET' && action === 'resources/image/upload') {
      const all = [...files].filter(([id]) => id.startsWith(url.searchParams.get('prefix') ?? ''));
      const at = Number(url.searchParams.get('next_cursor') ?? 0);
      const page = all.slice(at, at + 1).map(([public_id, f]) => ({ public_id, format: f.format, created_at: f.createdAt }));
      return json(200, { resources: page, ...(at + 1 < all.length ? { next_cursor: String(at + 1) } : {}) });
    }
    return json(404, { error: { message: 'unknown path' } });
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const env = {
    MEDIA_PROVIDER: 'cloudinary',
    CLOUDINARY_CLOUD_NAME: FAKE_CLOUD.name,
    CLOUDINARY_API_KEY: FAKE_CLOUD.key,
    CLOUDINARY_API_SECRET: FAKE_CLOUD.secret,
    CLOUDINARY_FOLDER: FAKE_CLOUD.folder,
    CLOUDINARY_TEST_ORIGIN: origin
  };
  return { files, state, env, stop: () => new Promise<void>((done) => { server.closeAllConnections(); server.close(() => done()); }) };
}
