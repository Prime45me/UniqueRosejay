import { env } from '../config/env.js';

/*
 * Minimal Cloudinary client for product images, used when MEDIA_PROVIDER=cloudinary.
 *
 * Plain HTTPS calls from the API server only: the key and secret never reach the browser, and no error
 * raised here contains them. Images are stored unmodified under a random public id; browsers never see a
 * Cloudinary address because the API delivers the file at its usual /api/media/products/ path.
 */
const UPLOAD_TIMEOUT_MS = 30_000;
const REQUEST_TIMEOUT_MS = 10_000;

export interface RemoteImage {
  name: string;
  createdAtMs: number;
}

function settings() {
  if (!env.cloudinary) throw new Error('Cloudinary is not configured');
  return env.cloudinary;
}

const publicId = (name: string) => `${settings().folder}/${name.slice(0, name.lastIndexOf('.'))}`;

async function call(path: string, init: RequestInit = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
  const { apiBase, cloudName, apiKey, apiSecret } = settings();
  const res = await fetch(`${apiBase}/v1_1/${cloudName}/${path}`, {
    ...init,
    headers: { authorization: `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString('base64')}` },
    signal: AbortSignal.timeout(timeoutMs)
  });
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  return { status: res.status, ok: res.ok, body };
}

export async function uploadToCloudinary(name: string, buf: Buffer, contentType: string): Promise<void> {
  const form = new FormData();
  form.set('file', new Blob([new Uint8Array(buf)], { type: contentType }), name);
  form.set('public_id', publicId(name));
  form.set('overwrite', 'false');
  const { ok, status, body } = await call('image/upload', { method: 'POST', body: form }, UPLOAD_TIMEOUT_MS);
  if (!ok) throw new Error(`Cloudinary upload returned HTTP ${status}`);
  // An account preset can rename or convert uploads; delivery would then fail, so treat it as a failed upload.
  if (body?.public_id !== publicId(name) || body?.format !== name.slice(name.lastIndexOf('.') + 1)) {
    throw new Error('Cloudinary stored the image under a different name or format; check the upload preset');
  }
}

/** Returns true when the image was removed and false when it did not exist. */
export async function deleteFromCloudinary(name: string): Promise<boolean> {
  const form = new FormData();
  form.set('public_id', publicId(name));
  form.set('invalidate', 'true');
  const { ok, status, body } = await call('image/destroy', { method: 'POST', body: form });
  if (status === 404 || body?.result === 'not found') return false;
  if (!ok || body?.result !== 'ok') throw new Error(`Cloudinary delete returned HTTP ${status}`);
  return true;
}

/** Fetches the stored file. Returns null when it does not exist; throws when Cloudinary cannot be reached. */
export async function fetchFromCloudinary(name: string): Promise<Buffer | null> {
  const { deliveryBase, cloudName } = settings();
  const extension = name.slice(name.lastIndexOf('.'));
  // fl_original: accounts that optimise by default would otherwise return a recompressed file in another format.
  const res = await fetch(`${deliveryBase}/${cloudName}/image/upload/fl_original/${publicId(name)}${extension}`, {
    redirect: 'error',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Cloudinary delivery returned HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

export async function listCloudinaryImages(): Promise<RemoteImage[]> {
  const prefix = `${settings().folder}/`;
  const images: RemoteImage[] = [];
  let cursor: string | undefined;
  do {
    const query = new URLSearchParams({ prefix, max_results: '500', ...(cursor ? { next_cursor: cursor } : {}) });
    const { ok, status, body } = await call(`resources/image/upload?${query}`);
    if (!ok || !Array.isArray(body?.resources)) throw new Error(`Cloudinary listing returned HTTP ${status}`);
    for (const item of body.resources as { public_id: string; format: string; created_at: string }[]) {
      images.push({ name: `${item.public_id.slice(prefix.length)}.${item.format}`, createdAtMs: Date.parse(item.created_at) });
    }
    cursor = typeof body.next_cursor === 'string' ? body.next_cursor : undefined;
  } while (cursor);
  return images;
}
