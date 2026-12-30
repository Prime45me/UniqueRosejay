import type { PoolClient } from 'pg';
import { pool } from '../db/client.js';
import { reservationsOpen } from '../hotels/hotels.js';
import { hasHotelTables } from '../hotels/tables.js';
import { ApiError } from '../lib/http.js';
import { recordAuditLog } from './audit.js';
import type { AuthenticatedAdmin } from './auth.js';
import type {
  AddHotelImageBody,
  CreateHotelBody,
  CreateRoomTypeBody,
  UpdateHotelBody,
  UpdateHotelImageBody,
  UpdateRoomTypeBody,
  UploadHotelImageQuery
} from './hotelSchemas.js';
import { deleteManagedImage, storeProductImage, validateImageUpload } from './media.js';
import { deleteManagedImageIfUnreferenced } from './storeOps.js';
import type { ReorderImagesBody } from './storeOpsSchemas.js';

/*
 * Administrator management of hotels, their accommodation categories and photographs. Every change and its
 * audit entry are written in one transaction. Photographs use the same storage and checks as product images.
 */

export interface Actor {
  admin: AuthenticatedAdmin;
  ip: string | null;
}

function mapPgError(err: unknown): never {
  const { code, constraint = '' } = err as { code?: string; constraint?: string };
  if (code === '23505') {
    if (constraint.includes('slug')) throw ApiError.conflict('A hotel with that slug already exists.');
    if (constraint.includes('room_types_name')) throw ApiError.conflict('This hotel already has a category with that name.');
    throw ApiError.conflict('This record already exists.');
  }
  if (code === '23514') throw ApiError.badRequest('A value is outside what Hotels allows.');
  throw err;
}

export async function hotelTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    mapPgError(err);
  } finally {
    client.release();
  }
}

export const auditHotel = (
  client: PoolClient,
  actor: Actor,
  action: string,
  entityType: string,
  entityId: string,
  metadata: Record<string, unknown>
) =>
  recordAuditLog(
    { actorAdminId: actor.admin.id, actorLabel: actor.admin.email, action, entityType, entityId, metadata, ipAddress: actor.ip },
    client
  );

interface HotelRow {
  id: string;
  slug: string;
  name: string;
  location: string | null;
  summary: string | null;
  description: string | null;
  facilities: string[];
  is_published: boolean;
  sort_order: number;
  created_at: Date;
  updated_at: Date;
}

const mapHotel = (row: HotelRow) => ({
  id: row.id,
  slug: row.slug,
  name: row.name,
  location: row.location,
  summary: row.summary,
  description: row.description,
  facilities: row.facilities,
  isPublished: row.is_published,
  sortOrder: row.sort_order,
  createdAt: row.created_at.toISOString(),
  updatedAt: row.updated_at.toISOString()
});

async function lockHotel(client: PoolClient, id: string): Promise<HotelRow> {
  const { rows } = await client.query<HotelRow>('SELECT * FROM hotels WHERE id = $1 FOR UPDATE', [id]);
  if (!rows[0]) throw ApiError.notFound('Hotel not found.');
  return rows[0];
}

/** Dashboard and notification counts. Null until migration 0008 is applied. */
export async function getHotelCounts() {
  if (!(await hasHotelTables())) return null;
  const { rows } = await pool.query<{ published: number; drafts: number; newRequests: number; inReview: number }>(`
    SELECT (SELECT count(*)::int FROM hotels WHERE is_published) AS published,
           (SELECT count(*)::int FROM hotels WHERE NOT is_published) AS drafts,
           (SELECT count(*)::int FROM hotel_reservations WHERE status = 'REQUESTED') AS "newRequests",
           (SELECT count(*)::int FROM hotel_reservations WHERE status = 'IN_REVIEW') AS "inReview"
  `);
  return { ...rows[0], reservationsOpen: reservationsOpen() };
}

export async function listAdminHotels() {
  const { rows } = await pool.query<HotelRow & { image_src: string | null; image_alt: string | null; images: number; room_types: number; open_requests: number }>(
    `SELECT h.*, i.src AS image_src, i.alt AS image_alt,
            (SELECT count(*)::int FROM hotel_images x WHERE x.hotel_id = h.id) AS images,
            (SELECT count(*)::int FROM hotel_room_types r WHERE r.hotel_id = h.id AND r.is_active) AS room_types,
            (SELECT count(*)::int FROM hotel_reservations q WHERE q.hotel_id = h.id AND q.status IN ('REQUESTED', 'IN_REVIEW')) AS open_requests
       FROM hotels h
       LEFT JOIN LATERAL (SELECT src, alt FROM hotel_images WHERE hotel_id = h.id ORDER BY sort_order, id LIMIT 1) i ON true
      ORDER BY h.sort_order, h.name`
  );
  return rows.map((row) => ({
    ...mapHotel(row),
    image: row.image_src ? { src: row.image_src, alt: row.image_alt } : null,
    imageCount: row.images,
    roomTypeCount: row.room_types,
    openRequests: row.open_requests
  }));
}

export async function getAdminHotel(id: string) {
  const { rows } = await pool.query<HotelRow>('SELECT * FROM hotels WHERE id = $1', [id]);
  if (!rows[0]) throw ApiError.notFound('Hotel not found.');
  const [rooms, images] = await Promise.all([
    pool.query(
      `SELECT id, name, description, max_guests AS "maxGuests", features, sort_order AS "sortOrder", is_active AS "isActive",
              (SELECT count(*)::int FROM hotel_reservations q WHERE q.room_type_id = r.id) AS "requestCount"
         FROM hotel_room_types r WHERE hotel_id = $1 ORDER BY sort_order, name`,
      [id]
    ),
    pool.query(
      `SELECT id, src, alt, width, height, is_illustrative AS "isIllustrative", sort_order AS "sortOrder"
         FROM hotel_images WHERE hotel_id = $1 ORDER BY sort_order, id`,
      [id]
    )
  ]);
  return { ...mapHotel(rows[0]), roomTypes: rooms.rows, images: images.rows, reservationsOpen: reservationsOpen() };
}

export async function createHotel(actor: Actor, input: CreateHotelBody) {
  const id = await hotelTransaction(async (client) => {
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO hotels (slug, name, location, summary, description, facilities, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [input.slug, input.name, input.location ?? null, input.summary ?? null, input.description ?? null, input.facilities ?? [], input.sortOrder ?? 0]
    );
    await auditHotel(client, actor, 'hotel.created', 'hotel', rows[0].id, { name: input.name, slug: input.slug });
    return rows[0].id;
  });
  return getAdminHotel(id);
}

export async function updateHotel(actor: Actor, id: string, input: UpdateHotelBody) {
  await hotelTransaction(async (client) => {
    const current = await lockHotel(client, id);
    const next = {
      slug: input.slug ?? current.slug,
      name: input.name ?? current.name,
      location: input.location === undefined ? current.location : input.location,
      summary: input.summary === undefined ? current.summary : input.summary,
      description: input.description === undefined ? current.description : input.description,
      facilities: input.facilities ?? current.facilities,
      is_published: input.isPublished ?? current.is_published,
      sort_order: input.sortOrder ?? current.sort_order
    };
    if (next.is_published) {
      const missing = (['location', 'summary', 'description'] as const).filter((field) => !next[field]);
      if (missing.length) {
        throw ApiError.badRequest(
          current.is_published
            ? `A published hotel needs a ${missing.join(', ')}. Unpublish it first, or fill this in.`
            : `Add a ${missing.join(', ')} before publishing.`,
          missing.map((field) => ({ path: field, message: 'Required to publish' }))
        );
      }
    }
    const changed = (Object.keys(next) as (keyof typeof next)[]).filter((key) => JSON.stringify(next[key]) !== JSON.stringify(current[key]));
    if (!changed.length) return;

    await client.query(
      `UPDATE hotels SET slug = $2, name = $3, location = $4, summary = $5, description = $6, facilities = $7,
                         is_published = $8, sort_order = $9 WHERE id = $1`,
      [id, next.slug, next.name, next.location, next.summary, next.description, next.facilities, next.is_published, next.sort_order]
    );
    const edits = changed.filter((key) => key !== 'is_published');
    if (edits.length) {
      const pick = (source: typeof next) => Object.fromEntries(edits.map((key) => [key, source[key]]));
      await auditHotel(client, actor, 'hotel.updated', 'hotel', id, { name: next.name, before: pick(current), after: pick(next) });
    }
    if (next.is_published !== current.is_published) {
      await auditHotel(client, actor, next.is_published ? 'hotel.published' : 'hotel.unpublished', 'hotel', id, { name: next.name, slug: next.slug });
    }
  });
  return getAdminHotel(id);
}

// ---- Accommodation categories ---------------------------------------------------------------

export async function createRoomType(actor: Actor, hotelId: string, input: CreateRoomTypeBody) {
  await hotelTransaction(async (client) => {
    await lockHotel(client, hotelId);
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO hotel_room_types (hotel_id, name, description, max_guests, features, sort_order, is_active)
       VALUES ($1, $2, $3, $4, $5,
               coalesce($6::int, (SELECT least(coalesce(max(sort_order) + 1, 0), 9999) FROM hotel_room_types WHERE hotel_id = $1)), $7)
       RETURNING id`,
      [hotelId, input.name, input.description ?? null, input.maxGuests ?? null, input.features ?? [], input.sortOrder ?? null, input.isActive ?? true]
    );
    await auditHotel(client, actor, 'hotel.room_type_created', 'hotel_room_type', rows[0].id, { hotelId, name: input.name });
  });
  return getAdminHotel(hotelId);
}

interface RoomTypeRow {
  name: string;
  description: string | null;
  max_guests: number | null;
  features: string[];
  sort_order: number;
  is_active: boolean;
}

export async function updateRoomType(actor: Actor, hotelId: string, roomTypeId: string, input: UpdateRoomTypeBody) {
  await hotelTransaction(async (client) => {
    const { rows } = await client.query<RoomTypeRow>(
      `SELECT name, description, max_guests, features, sort_order, is_active
         FROM hotel_room_types WHERE id = $1 AND hotel_id = $2 FOR UPDATE`,
      [roomTypeId, hotelId]
    );
    const current = rows[0];
    if (!current) throw ApiError.notFound('Accommodation category not found.');
    const next: RoomTypeRow = {
      name: input.name ?? current.name,
      description: input.description === undefined ? current.description : input.description,
      max_guests: input.maxGuests === undefined ? current.max_guests : input.maxGuests,
      features: input.features ?? current.features,
      sort_order: input.sortOrder ?? current.sort_order,
      is_active: input.isActive ?? current.is_active
    };
    if (JSON.stringify(next) === JSON.stringify(current)) return;
    await client.query(
      `UPDATE hotel_room_types SET name = $2, description = $3, max_guests = $4, features = $5, sort_order = $6, is_active = $7 WHERE id = $1`,
      [roomTypeId, next.name, next.description, next.max_guests, next.features, next.sort_order, next.is_active]
    );
    await auditHotel(client, actor, 'hotel.room_type_updated', 'hotel_room_type', roomTypeId, { hotelId, before: current, after: next });
  });
  return getAdminHotel(hotelId);
}

/** Only a category nobody has asked for can be deleted; otherwise it is hidden so the request keeps its record. */
export async function deleteRoomType(actor: Actor, hotelId: string, roomTypeId: string) {
  await hotelTransaction(async (client) => {
    const { rows } = await client.query<{ name: string }>('SELECT name FROM hotel_room_types WHERE id = $1 AND hotel_id = $2 FOR UPDATE', [roomTypeId, hotelId]);
    if (!rows[0]) throw ApiError.notFound('Accommodation category not found.');
    const used = await client.query('SELECT 1 FROM hotel_reservations WHERE room_type_id = $1 LIMIT 1', [roomTypeId]);
    if (used.rowCount) throw ApiError.conflict('This category has reservation requests, so it cannot be deleted. Hide it instead.');
    await client.query('DELETE FROM hotel_room_types WHERE id = $1', [roomTypeId]);
    await auditHotel(client, actor, 'hotel.room_type_deleted', 'hotel_room_type', roomTypeId, { hotelId, name: rows[0].name });
  });
  return getAdminHotel(hotelId);
}

// ---- Photographs ----------------------------------------------------------------------------

async function insertImage(client: PoolClient, hotelId: string, image: AddHotelImageBody) {
  await lockHotel(client, hotelId);
  const { rows } = await client.query<{ id: string }>(
    `INSERT INTO hotel_images (hotel_id, src, alt, width, height, is_illustrative, sort_order)
     VALUES ($1, $2, $3, $4, $5, $6, (SELECT least(coalesce(max(sort_order) + 1, 0), 999) FROM hotel_images WHERE hotel_id = $1))
     RETURNING id`,
    [hotelId, image.src, image.alt, image.width, image.height, image.isIllustrative]
  );
  return rows[0].id;
}

export async function addHotelImage(actor: Actor, hotelId: string, input: AddHotelImageBody) {
  await hotelTransaction(async (client) => {
    const id = await insertImage(client, hotelId, input);
    await auditHotel(client, actor, 'hotel.image_added', 'hotel_image', id, { hotelId, src: input.src, isIllustrative: input.isIllustrative });
  });
  return getAdminHotel(hotelId);
}

/** The file is stored before the record and removed again if the record cannot be saved. */
export async function uploadHotelImage(actor: Actor, hotelId: string, body: unknown, contentType: string | undefined, input: UploadHotelImageQuery) {
  const image = validateImageUpload(body, contentType);
  const exists = await pool.query('SELECT 1 FROM hotels WHERE id = $1', [hotelId]);
  if (!exists.rowCount) throw ApiError.notFound('Hotel not found.');
  const stored = await storeProductImage(body as Buffer, image);
  try {
    await hotelTransaction(async (client) => {
      const id = await insertImage(client, hotelId, { ...input, src: stored.src, width: image.width, height: image.height });
      await auditHotel(client, actor, 'hotel.image_uploaded', 'hotel_image', id, {
        hotelId,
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
  return getAdminHotel(hotelId);
}

export async function updateHotelImage(actor: Actor, hotelId: string, imageId: string, input: UpdateHotelImageBody) {
  await hotelTransaction(async (client) => {
    const { rows } = await client.query<{ alt: string; isIllustrative: boolean }>(
      'SELECT alt, is_illustrative AS "isIllustrative" FROM hotel_images WHERE id = $1 AND hotel_id = $2 FOR UPDATE',
      [imageId, hotelId]
    );
    const current = rows[0];
    if (!current) throw ApiError.notFound('Image not found for this hotel.');
    const next = { alt: input.alt ?? current.alt, isIllustrative: input.isIllustrative ?? current.isIllustrative };
    await client.query('UPDATE hotel_images SET alt = $2, is_illustrative = $3 WHERE id = $1', [imageId, next.alt, next.isIllustrative]);
    await auditHotel(client, actor, 'hotel.image_updated', 'hotel_image', imageId, { hotelId, before: current, after: next });
  });
  return getAdminHotel(hotelId);
}

export async function reorderHotelImages(actor: Actor, hotelId: string, { imageIds }: ReorderImagesBody) {
  await hotelTransaction(async (client) => {
    await lockHotel(client, hotelId);
    const { rows } = await client.query<{ id: string }>('SELECT id FROM hotel_images WHERE hotel_id = $1 ORDER BY sort_order, id', [hotelId]);
    const current = rows.map((row) => row.id);
    if (current.length !== imageIds.length || !imageIds.every((id) => current.includes(id))) {
      throw ApiError.conflict('The image list has changed. Reload the hotel and try again.');
    }
    await client.query(
      `UPDATE hotel_images i SET sort_order = o.position - 1
         FROM unnest($1::uuid[]) WITH ORDINALITY AS o (id, position) WHERE i.id = o.id`,
      [imageIds]
    );
    await auditHotel(client, actor, 'hotel.images_reordered', 'hotel', hotelId, { before: current, after: imageIds });
  });
  return getAdminHotel(hotelId);
}

export async function removeHotelImage(actor: Actor, hotelId: string, imageId: string) {
  const src = await hotelTransaction(async (client) => {
    const { rows } = await client.query<{ src: string }>('DELETE FROM hotel_images WHERE id = $1 AND hotel_id = $2 RETURNING src', [imageId, hotelId]);
    if (!rows[0]) throw ApiError.notFound('Image not found for this hotel.');
    await auditHotel(client, actor, 'hotel.image_removed', 'hotel_image', imageId, { hotelId, src: rows[0].src });
    return rows[0].src;
  });
  // After the commit. A failure leaves an unused file for media:cleanup, never a record without its file.
  await deleteManagedImageIfUnreferenced(src).catch(() => false);
  return getAdminHotel(hotelId);
}
