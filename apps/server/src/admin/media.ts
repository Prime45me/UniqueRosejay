import { randomUUID } from 'node:crypto';
import { mkdir, open, readdir, rename, stat, unlink } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from '../config/env.js';
import { ApiError } from '../lib/http.js';
import { deleteFromCloudinary, fetchFromCloudinary, listCloudinaryImages, uploadToCloudinary } from './cloudinary.js';

/*
 * Product media storage (Phase 3D).
 *
 * Uploaded product images are stored on the API server's local filesystem, or in Cloudinary when
 * MEDIA_PROVIDER=cloudinary, and are always served by the API at
 * /api/media/products/<uuid>.<ext>. Browsers reach that path through the Next.js /api/* rewrite, so
 * images are same-origin and need no next/image remote-host configuration.
 *
 * Guarantees:
 *   - Only JPEG, PNG and WebP are accepted. The format is decided by the file's magic bytes, and the
 *     declared Content-Type must agree with it. SVG (scriptable) and anything unrecognised is refused.
 *   - Files are named by the server (random UUID). Client-supplied names never reach the filesystem.
 *   - Writes go to a temporary file which is flushed and atomically renamed, so a failed upload never
 *     leaves a partial file at a served path.
 *   - Callers write the file BEFORE the database transaction and delete it if the transaction fails, so
 *     a failed upload cannot leave a product_images row pointing at a missing file.
 *
 * Durability: local disk is only as durable as the host. For a multi-instance or ephemeral deployment
 * use MEDIA_PROVIDER=cloudinary, or set MEDIA_STORAGE_DIR to a persistent volume. The stored src is the same
 * for both, and files already on disk keep being served after a switch to Cloudinary; nothing is moved
 * automatically (see docs/DEPLOYMENT.md).
 */

const here = dirname(fileURLToPath(import.meta.url));
const DEFAULT_DIR = resolve(here, '../../storage/media');

export const MEDIA_ROOT = resolve(process.env.MEDIA_STORAGE_DIR?.trim() || DEFAULT_DIR);
export const PRODUCT_MEDIA_DIR = join(MEDIA_ROOT, 'products');
export const MEDIA_URL_PREFIX = '/api/media/products/';
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGE_DIMENSION = 10000;

export type ImageFormat = 'jpeg' | 'png' | 'webp';

export const ALLOWED_IMAGE_TYPES: Record<string, ImageFormat> = {
  'image/jpeg': 'jpeg',
  'image/jpg': 'jpeg',
  'image/png': 'png',
  'image/webp': 'webp'
};

const EXTENSION: Record<ImageFormat, string> = { jpeg: 'jpg', png: 'png', webp: 'webp' };
export const CONTENT_TYPE_BY_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp'
};

/** Stored file names are always `<uuid>.<ext>`. Anything else is rejected before touching the disk. */
export const MANAGED_FILE_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

export class StorageUnavailableError extends ApiError {
  constructor() {
    super(503, 'STORAGE_UNAVAILABLE', 'Image storage is temporarily unavailable. Nothing was changed; please try again.');
  }
}

/** Identifies the format from the file signature, never from the name or declared type. */
export function sniffImageFormat(buf: Buffer): ImageFormat | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

/** Reads pixel dimensions from the image header. Returns null when the header is malformed. */
export function readImageDimensions(buf: Buffer, format: ImageFormat): { width: number; height: number } | null {
  try {
    if (format === 'png') {
      if (buf.length < 24 || buf.toString('ascii', 12, 16) !== 'IHDR') return null;
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }
    if (format === 'webp') {
      const chunk = buf.toString('ascii', 12, 16);
      if (chunk === 'VP8X' && buf.length >= 30) {
        return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
      }
      if (chunk === 'VP8 ' && buf.length >= 30) {
        if (buf[23] !== 0x9d || buf[24] !== 0x01 || buf[25] !== 0x2a) return null;
        return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
      }
      if (chunk === 'VP8L' && buf.length >= 25) {
        if (buf[20] !== 0x2f) return null;
        const bits = buf.readUInt32LE(21);
        return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
      }
      return null;
    }
    // JPEG: walk segments until a start-of-frame marker.
    let offset = 2;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xff) return null;
      const marker = buf[offset + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2;
        continue;
      }
      const length = buf.readUInt16BE(offset + 2);
      if (length < 2) return null;
      const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (isSof) {
        return { height: buf.readUInt16BE(offset + 5), width: buf.readUInt16BE(offset + 7) };
      }
      offset += 2 + length;
    }
    return null;
  } catch {
    return null;
  }
}

export interface ValidatedImage {
  format: ImageFormat;
  extension: string;
  contentType: string;
  width: number;
  height: number;
  bytes: number;
}

/** Validates an uploaded image buffer against the declared Content-Type. Throws ApiError on failure. */
export function validateImageUpload(buf: unknown, declaredType: string | undefined): ValidatedImage {
  if (!Buffer.isBuffer(buf) || buf.length === 0) {
    throw ApiError.badRequest('Attach an image file (JPEG, PNG or WebP).');
  }
  if (buf.length > MAX_IMAGE_BYTES) {
    throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Images must be 5 MB or smaller.');
  }
  const declared = (declaredType ?? '').split(';')[0].trim().toLowerCase();
  const declaredFormat = ALLOWED_IMAGE_TYPES[declared];
  if (!declaredFormat) {
    throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Only JPEG, PNG and WebP images are supported.');
  }
  const actual = sniffImageFormat(buf);
  if (!actual) {
    throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'The file is not a valid JPEG, PNG or WebP image.');
  }
  if (actual !== declaredFormat) {
    throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'The file content does not match its declared image type.');
  }
  const dims = readImageDimensions(buf, actual);
  if (!dims || dims.width < 1 || dims.height < 1) {
    throw ApiError.badRequest('The image header could not be read. The file may be corrupt.');
  }
  if (dims.width > MAX_IMAGE_DIMENSION || dims.height > MAX_IMAGE_DIMENSION) {
    throw ApiError.badRequest(`Images must be at most ${MAX_IMAGE_DIMENSION}px on each side.`);
  }
  const extension = EXTENSION[actual];
  return { format: actual, extension, contentType: CONTENT_TYPE_BY_EXTENSION[extension], width: dims.width, height: dims.height, bytes: buf.length };
}

/** True when `src` points at a file this module manages (and may therefore delete). */
export function managedFileName(src: string): string | null {
  if (!src.startsWith(MEDIA_URL_PREFIX)) return null;
  const name = src.slice(MEDIA_URL_PREFIX.length);
  return MANAGED_FILE_PATTERN.test(name) ? name : null;
}

export function managedFilePath(name: string): string {
  if (!MANAGED_FILE_PATTERN.test(name)) throw ApiError.notFound('Image not found.');
  return join(PRODUCT_MEDIA_DIR, name);
}

/** Atomically writes the image and returns its public src. Throws StorageUnavailableError on I/O failure. */
export async function storeProductImage(buf: Buffer, image: ValidatedImage): Promise<{ name: string; src: string }> {
  const name = `${randomUUID()}.${image.extension}`;
  if (env.cloudinary) {
    try {
      await uploadToCloudinary(name, buf, image.contentType);
      return { name, src: `${MEDIA_URL_PREFIX}${name}` };
    } catch (err) {
      console.error('Product image storage failed:', (err as Error).message);
      // The upload may have succeeded even though its response was lost.
      await deleteFromCloudinary(name).catch(() => undefined);
      throw new StorageUnavailableError();
    }
  }
  const finalPath = join(PRODUCT_MEDIA_DIR, name);
  const tempPath = join(PRODUCT_MEDIA_DIR, `.tmp-${randomUUID()}`);
  try {
    await mkdir(PRODUCT_MEDIA_DIR, { recursive: true });
    const handle = await open(tempPath, 'wx', 0o640);
    try {
      await handle.writeFile(buf);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(tempPath, finalPath);
    return { name, src: `${MEDIA_URL_PREFIX}${name}` };
  } catch (err) {
    await unlink(tempPath).catch(() => undefined);
    console.error('Product image storage failed:', (err as Error).message);
    throw new StorageUnavailableError();
  }
}

/** Best-effort removal of a managed file. Unmanaged sources (e.g. /images/...) are never touched. */
export async function deleteManagedImage(src: string): Promise<boolean> {
  const name = managedFileName(src);
  if (!name) return false;
  try {
    return await deleteStoredFile(name);
  } catch {
    console.error('Could not delete product image file (left for orphan cleanup):', name);
    return false;
  }
}

/** Removes a stored file from disk or, when it is not on disk, from Cloudinary. */
async function deleteStoredFile(name: string): Promise<boolean> {
  try {
    await unlink(join(PRODUCT_MEDIA_DIR, name));
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    return env.cloudinary ? deleteFromCloudinary(name) : false;
  }
}

/** Loads an image that is not on this server's disk. Null when it does not exist anywhere. */
export async function fetchRemoteImage(name: string): Promise<Buffer | null> {
  if (!env.cloudinary) return null;
  try {
    return await fetchFromCloudinary(name);
  } catch (err) {
    console.error('Product image retrieval failed:', (err as Error).message);
    throw new ApiError(503, 'STORAGE_UNAVAILABLE', 'This image is temporarily unavailable.');
  }
}

export interface StoredImage {
  name: string;
  mtimeMs: number;
  remove: () => Promise<unknown>;
}

/** Lists managed files on disk and in Cloudinary with their age (used by the orphan cleanup command). */
export async function listStoredProductImages(): Promise<StoredImage[]> {
  const remote = env.cloudinary ? await listCloudinaryImages() : [];
  return [
    ...(await listLocalImages()),
    ...remote
      .filter((image) => MANAGED_FILE_PATTERN.test(image.name))
      .map((image) => ({ name: image.name, mtimeMs: image.createdAtMs, remove: () => deleteFromCloudinary(image.name) }))
  ];
}

async function listLocalImages(): Promise<StoredImage[]> {
  let entries: string[];
  try {
    entries = await readdir(PRODUCT_MEDIA_DIR);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw err;
  }
  const out: StoredImage[] = [];
  for (const name of entries) {
    if (!name.startsWith('.tmp-') && !MANAGED_FILE_PATTERN.test(name)) continue;
    const path = join(PRODUCT_MEDIA_DIR, name);
    const info = await stat(path);
    if (info.isFile()) out.push({ name, mtimeMs: info.mtimeMs, remove: () => unlink(path) });
  }
  return out;
}
