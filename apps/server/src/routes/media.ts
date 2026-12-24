import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { CONTENT_TYPE_BY_EXTENSION, MANAGED_FILE_PATTERN, fetchRemoteImage, managedFilePath } from '../admin/media.js';
import { ApiError, asyncHandler } from '../lib/http.js';

/*
 * GET /api/media/products/:file — public, read-only delivery of uploaded product images.
 * Only server-generated `<uuid>.<ext>` names are accepted (no traversal possible), the content type is
 * fixed by extension, and the response forbids sniffing and script execution. Names are random and never
 * reused, so responses are cacheable as immutable.
 */
export const mediaRouter = Router();

const mediaLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 3000, standardHeaders: true, legacyHeaders: false });

mediaRouter.get(
  '/products/:file',
  mediaLimit,
  asyncHandler(async (req, res) => {
    const file = String(req.params.file);
    if (!MANAGED_FILE_PATTERN.test(file)) throw ApiError.notFound('Image not found.');
    const path = managedFilePath(file);
    const info = await stat(path).catch(() => null);
    const local = info?.isFile() ? info : null;
    const remote = local ? null : await fetchRemoteImage(file);
    if (!local && !remote) throw ApiError.notFound('Image not found.');
    const ext = file.slice(file.lastIndexOf('.') + 1);
    res.setHeader('Content-Type', CONTENT_TYPE_BY_EXTENSION[ext]);
    res.setHeader('Content-Length', String(local ? local.size : remote!.length));
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    if (remote) {
      res.end(remote);
      return;
    }
    const stream = createReadStream(path);
    stream.on('error', () => {
      if (!res.headersSent) res.status(404).end();
      else res.destroy();
    });
    stream.pipe(res);
  })
);
