/*
 * Orphaned image cleanup (products, hotels and apartments).
 *
 *   npm run media:cleanup --workspace apps/server            # dry run: report only
 *   npm run media:cleanup --workspace apps/server -- --apply # delete orphans
 *
 * A stored file is an orphan when no product_images, hotel_images or apartment_images row references it. Orphans arise only when a
 * post-commit file deletion fails (the database is always updated first). Files younger than the
 * grace period are skipped so an upload in flight — file written, row not yet committed — is never
 * removed. Leftover temporary files (.tmp-*) older than the grace period are removed as well.
 */
import { hasApartmentTables } from '../apartments/tables.js';
import { env } from '../config/env.js';
import { pool } from '../db/client.js';
import { hasHotelTables } from '../hotels/tables.js';
import { MEDIA_URL_PREFIX, PRODUCT_MEDIA_DIR, listStoredProductImages } from './media.js';

const GRACE_MS = 60 * 60 * 1000;

async function main() {
  const apply = process.argv.includes('--apply');
  const files = await listStoredProductImages();
  const hotels = (await hasHotelTables()) ? 'UNION SELECT src FROM hotel_images WHERE src LIKE $1' : '';
  const apartments = (await hasApartmentTables()) ? 'UNION SELECT src FROM apartment_images WHERE src LIKE $1' : '';
  const { rows } = await pool.query<{ src: string }>(`SELECT src FROM product_images WHERE src LIKE $1 ${hotels} ${apartments}`, [`${MEDIA_URL_PREFIX}%`]);
  const referenced = new Set(rows.map((r) => r.src.slice(MEDIA_URL_PREFIX.length)));
  const now = Date.now();

  const orphans = files.filter((f) => !referenced.has(f.name) && now - f.mtimeMs > GRACE_MS);
  const recent = files.filter((f) => !referenced.has(f.name) && now - f.mtimeMs <= GRACE_MS);
  const missing = [...referenced].filter((name) => !files.some((f) => f.name === name));

  console.log(`Media directory: ${PRODUCT_MEDIA_DIR}`);
  if (env.cloudinary) console.log(`Cloudinary folder: ${env.cloudinary.folder}`);
  console.log(`Stored files: ${files.length}. Referenced by products, hotels or apartments: ${referenced.size}.`);
  console.log(`Orphans older than 1 hour: ${orphans.length}. Unreferenced but recent (skipped): ${recent.length}.`);
  if (missing.length) console.log(`WARNING: ${missing.length} image row(s) reference a missing file: ${missing.join(', ')}`);

  for (const orphan of orphans) {
    if (apply) {
      await orphan.remove();
      console.log(`deleted ${orphan.name}`);
    } else {
      console.log(`would delete ${orphan.name}`);
    }
  }
  if (!apply && orphans.length) console.log('Dry run only. Re-run with --apply to delete.');
}

main()
  .catch((err) => {
    console.error('Media cleanup failed:', (err as Error).message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
