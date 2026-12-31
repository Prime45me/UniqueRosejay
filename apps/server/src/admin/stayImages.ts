import type { PoolClient } from 'pg';
import { pool } from '../db/client.js';
import { ApiError } from '../lib/http.js';
import type { StayDivision } from '../stays/division.js';
import { deleteManagedImage, storeProductImage, validateImageUpload } from './media.js';
import type { AddStayImageBody, UpdateStayImageBody, UploadStayImageQuery } from './staySchemas.js';
import { auditStay, stayTransaction, type Actor } from './stayTools.js';
import { deleteManagedImageIfUnreferenced } from './storeOps.js';
import type { ReorderImagesBody } from './storeOpsSchemas.js';

/**
 * Photographs of a hotel or an apartment. They use the same storage and checks as product images. Every function
 * returns the updated listing through `load`.
 */
export function createStayImages<T>(division: StayDivision, load: (id: string) => Promise<T>) {
  const { owner, label } = division;
  const table = `${owner}_images`;
  const column = `${owner}_id`;
  const ownerId = (id: string) => ({ [`${owner}Id`]: id });
  const notFound = () => ApiError.notFound(`Image not found for this ${owner}.`);

  const lockOwner = async (client: PoolClient, id: string) => {
    const { rowCount } = await client.query(`SELECT 1 FROM ${owner}s WHERE id = $1 FOR UPDATE`, [id]);
    if (!rowCount) throw ApiError.notFound(`${label} not found.`);
  };
  const insert = async (client: PoolClient, id: string, image: AddStayImageBody) => {
    await lockOwner(client, id);
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO ${table} (${column}, src, alt, width, height, is_illustrative, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, (SELECT least(coalesce(max(sort_order) + 1, 0), 999) FROM ${table} WHERE ${column} = $1))
       RETURNING id`,
      [id, image.src, image.alt, image.width, image.height, image.isIllustrative]
    );
    return rows[0].id;
  };

  return {
    async add(actor: Actor, id: string, input: AddStayImageBody) {
      await stayTransaction(division, async (client) => {
        const imageId = await insert(client, id, input);
        await auditStay(client, actor, `${owner}.image_added`, table.slice(0, -1), imageId, { ...ownerId(id), src: input.src, isIllustrative: input.isIllustrative });
      });
      return load(id);
    },

    /** The file is stored before the record and removed again if the record cannot be saved. */
    async upload(actor: Actor, id: string, body: unknown, contentType: string | undefined, input: UploadStayImageQuery) {
      const image = validateImageUpload(body, contentType);
      const exists = await pool.query(`SELECT 1 FROM ${owner}s WHERE id = $1`, [id]);
      if (!exists.rowCount) throw ApiError.notFound(`${label} not found.`);
      const stored = await storeProductImage(body as Buffer, image);
      try {
        await stayTransaction(division, async (client) => {
          const imageId = await insert(client, id, { ...input, src: stored.src, width: image.width, height: image.height });
          await auditStay(client, actor, `${owner}.image_uploaded`, table.slice(0, -1), imageId, {
            ...ownerId(id),
            src: stored.src,
            isIllustrative: input.isIllustrative,
            format: image.format,
            bytes: image.bytes
          });
        });
      } catch (err) {
        await deleteManagedImage(stored.src);
        throw err;
      }
      return load(id);
    },

    async update(actor: Actor, id: string, imageId: string, input: UpdateStayImageBody) {
      await stayTransaction(division, async (client) => {
        const { rows } = await client.query<{ alt: string; isIllustrative: boolean }>(
          `SELECT alt, is_illustrative AS "isIllustrative" FROM ${table} WHERE id = $1 AND ${column} = $2 FOR UPDATE`,
          [imageId, id]
        );
        const current = rows[0];
        if (!current) throw notFound();
        const next = { alt: input.alt ?? current.alt, isIllustrative: input.isIllustrative ?? current.isIllustrative };
        await client.query(`UPDATE ${table} SET alt = $2, is_illustrative = $3 WHERE id = $1`, [imageId, next.alt, next.isIllustrative]);
        await auditStay(client, actor, `${owner}.image_updated`, table.slice(0, -1), imageId, { ...ownerId(id), before: current, after: next });
      });
      return load(id);
    },

    /** The first photograph is the cover. */
    async reorder(actor: Actor, id: string, { imageIds }: ReorderImagesBody) {
      await stayTransaction(division, async (client) => {
        await lockOwner(client, id);
        const { rows } = await client.query<{ id: string }>(`SELECT id FROM ${table} WHERE ${column} = $1 ORDER BY sort_order, id`, [id]);
        const current = rows.map((row) => row.id);
        if (current.length !== imageIds.length || !imageIds.every((item) => current.includes(item))) {
          throw ApiError.conflict(`The image list has changed. Reload the ${owner} and try again.`);
        }
        await client.query(
          `UPDATE ${table} i SET sort_order = o.position - 1
             FROM unnest($1::uuid[]) WITH ORDINALITY AS o (id, position) WHERE i.id = o.id`,
          [imageIds]
        );
        await auditStay(client, actor, `${owner}.images_reordered`, owner, id, { before: current, after: imageIds });
      });
      return load(id);
    },

    async remove(actor: Actor, id: string, imageId: string) {
      const src = await stayTransaction(division, async (client) => {
        const { rows } = await client.query<{ src: string }>(`DELETE FROM ${table} WHERE id = $1 AND ${column} = $2 RETURNING src`, [imageId, id]);
        if (!rows[0]) throw notFound();
        await auditStay(client, actor, `${owner}.image_removed`, table.slice(0, -1), imageId, { ...ownerId(id), src: rows[0].src });
        return rows[0].src;
      });
      // After the commit. A failure leaves an unused file for media:cleanup, never a record without its file.
      await deleteManagedImageIfUnreferenced(src).catch(() => false);
      return load(id);
    }
  };
}
