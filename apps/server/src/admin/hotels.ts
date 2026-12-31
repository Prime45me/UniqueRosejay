import type { PoolClient } from 'pg';
import { pool } from '../db/client.js';
import { reservationsOpen } from '../hotels/hotels.js';
import { hasHotelTables } from '../hotels/tables.js';
import { ApiError } from '../lib/http.js';
import { HOTELS } from '../stays/division.js';
import type { CreateHotelBody, CreateRoomTypeBody, UpdateHotelBody, UpdateRoomTypeBody } from './hotelSchemas.js';
import { createStayImages } from './stayImages.js';
import { createStayRequestAdmin } from './stayRequests.js';
import { assertPublishable, auditStay, stayCounts, stayTransaction, type Actor } from './stayTools.js';

/*
 * Administrator management of hotels and their accommodation categories. Every change and its audit entry are
 * written in one transaction. Photographs and reservation requests are shared with Apartments.
 */

const hotelTransaction = <T>(work: (client: PoolClient) => Promise<T>) =>
  stayTransaction(HOTELS, work, (constraint) => {
    if (constraint.includes('slug')) return 'A hotel with that slug already exists.';
    if (constraint.includes('room_types_name')) return 'This hotel already has a category with that name.';
  });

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
  return { ...(await stayCounts(HOTELS)), reservationsOpen: reservationsOpen() };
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
    await auditStay(client, actor, 'hotel.created', 'hotel', rows[0].id, { name: input.name, slug: input.slug });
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
    if (next.is_published) assertPublishable(HOTELS, next, current.is_published);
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
      await auditStay(client, actor, 'hotel.updated', 'hotel', id, { name: next.name, before: pick(current), after: pick(next) });
    }
    if (next.is_published !== current.is_published) {
      await auditStay(client, actor, next.is_published ? 'hotel.published' : 'hotel.unpublished', 'hotel', id, { name: next.name, slug: next.slug });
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
    await auditStay(client, actor, 'hotel.room_type_created', 'hotel_room_type', rows[0].id, { hotelId, name: input.name });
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
    await auditStay(client, actor, 'hotel.room_type_updated', 'hotel_room_type', roomTypeId, { hotelId, before: current, after: next });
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
    await auditStay(client, actor, 'hotel.room_type_deleted', 'hotel_room_type', roomTypeId, { hotelId, name: rows[0].name });
  });
  return getAdminHotel(hotelId);
}

// ---- Photographs and reservation requests ---------------------------------------------------

export const hotelImages = createStayImages(HOTELS, getAdminHotel);

export const hotelRequests = createStayRequestAdmin(HOTELS, { auditPrefix: 'reservation', extraColumns: 'r.room_type_name AS "roomTypeName",' });
