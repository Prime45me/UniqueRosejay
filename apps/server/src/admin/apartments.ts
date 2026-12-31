import type { PoolClient } from 'pg';
import { apartmentReservationsOpen } from '../apartments/apartments.js';
import { hasApartmentTables } from '../apartments/tables.js';
import { pool } from '../db/client.js';
import { ApiError } from '../lib/http.js';
import { APARTMENTS } from '../stays/division.js';
import type { CreateApartmentBody, UpdateApartmentBody } from './apartmentSchemas.js';
import { createStayImages } from './stayImages.js';
import { createStayRequestAdmin } from './stayRequests.js';
import { assertPublishable, auditStay, stayCounts, stayTransaction, type Actor } from './stayTools.js';

/*
 * Administrator management of apartments. Every change and its audit entry are written in one transaction.
 * Photographs and reservation requests are shared with Hotels.
 */

const apartmentTransaction = <T>(work: (client: PoolClient) => Promise<T>) =>
  stayTransaction(APARTMENTS, work, (constraint) => (constraint.includes('slug') ? 'An apartment with that slug already exists.' : undefined));

interface ApartmentRow {
  id: string;
  slug: string;
  name: string;
  location: string | null;
  summary: string | null;
  description: string | null;
  apartment_type: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  max_guests: number | null;
  facilities: string[];
  other_details: string | null;
  is_published: boolean;
  sort_order: number;
  created_at: Date;
  updated_at: Date;
}

const mapApartment = (row: ApartmentRow) => ({
  id: row.id,
  slug: row.slug,
  name: row.name,
  location: row.location,
  summary: row.summary,
  description: row.description,
  apartmentType: row.apartment_type,
  bedrooms: row.bedrooms,
  bathrooms: row.bathrooms,
  maxGuests: row.max_guests,
  facilities: row.facilities,
  otherDetails: row.other_details,
  isPublished: row.is_published,
  sortOrder: row.sort_order,
  createdAt: row.created_at.toISOString(),
  updatedAt: row.updated_at.toISOString()
});

/** Dashboard and notification counts. Null until migration 0009 is applied. */
export async function getApartmentCounts() {
  if (!(await hasApartmentTables())) return null;
  return { ...(await stayCounts(APARTMENTS)), reservationsOpen: apartmentReservationsOpen() };
}

export async function listAdminApartments() {
  const { rows } = await pool.query<ApartmentRow & { image_src: string | null; image_alt: string | null; images: number; open_requests: number }>(
    `SELECT a.*, i.src AS image_src, i.alt AS image_alt,
            (SELECT count(*)::int FROM apartment_images x WHERE x.apartment_id = a.id) AS images,
            (SELECT count(*)::int FROM apartment_reservations q WHERE q.apartment_id = a.id AND q.status IN ('REQUESTED', 'IN_REVIEW')) AS open_requests
       FROM apartments a
       LEFT JOIN LATERAL (SELECT src, alt FROM apartment_images WHERE apartment_id = a.id ORDER BY sort_order, id LIMIT 1) i ON true
      ORDER BY a.sort_order, a.name`
  );
  return rows.map((row) => ({
    ...mapApartment(row),
    image: row.image_src ? { src: row.image_src, alt: row.image_alt } : null,
    imageCount: row.images,
    openRequests: row.open_requests
  }));
}

export async function getAdminApartment(id: string) {
  const { rows } = await pool.query<ApartmentRow>('SELECT * FROM apartments WHERE id = $1', [id]);
  if (!rows[0]) throw ApiError.notFound('Apartment not found.');
  const images = await pool.query(
    `SELECT id, src, alt, width, height, is_illustrative AS "isIllustrative", sort_order AS "sortOrder"
       FROM apartment_images WHERE apartment_id = $1 ORDER BY sort_order, id`,
    [id]
  );
  return { ...mapApartment(rows[0]), images: images.rows, reservationsOpen: apartmentReservationsOpen() };
}

export async function createApartment(actor: Actor, input: CreateApartmentBody) {
  const id = await apartmentTransaction(async (client) => {
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO apartments (slug, name, location, summary, description, apartment_type, bedrooms, bathrooms, max_guests, facilities, other_details, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id`,
      [
        input.slug,
        input.name,
        input.location ?? null,
        input.summary ?? null,
        input.description ?? null,
        input.apartmentType ?? null,
        input.bedrooms ?? null,
        input.bathrooms ?? null,
        input.maxGuests ?? null,
        input.facilities ?? [],
        input.otherDetails ?? null,
        input.sortOrder ?? 0
      ]
    );
    await auditStay(client, actor, 'apartment.created', 'apartment', rows[0].id, { name: input.name, slug: input.slug });
    return rows[0].id;
  });
  return getAdminApartment(id);
}

/** `undefined` leaves a detail as it is; null clears it. */
const pick = <T>(next: T | undefined, current: T): T => (next === undefined ? current : next);

export async function updateApartment(actor: Actor, id: string, input: UpdateApartmentBody) {
  await apartmentTransaction(async (client) => {
    const { rows } = await client.query<ApartmentRow>('SELECT * FROM apartments WHERE id = $1 FOR UPDATE', [id]);
    const current = rows[0];
    if (!current) throw ApiError.notFound('Apartment not found.');
    const next = {
      slug: pick(input.slug, current.slug),
      name: pick(input.name, current.name),
      location: pick(input.location, current.location),
      summary: pick(input.summary, current.summary),
      description: pick(input.description, current.description),
      apartment_type: pick(input.apartmentType, current.apartment_type),
      bedrooms: pick(input.bedrooms, current.bedrooms),
      bathrooms: pick(input.bathrooms, current.bathrooms),
      max_guests: pick(input.maxGuests, current.max_guests),
      facilities: pick(input.facilities, current.facilities),
      other_details: pick(input.otherDetails, current.other_details),
      is_published: pick(input.isPublished, current.is_published),
      sort_order: pick(input.sortOrder, current.sort_order)
    };
    if (next.is_published) assertPublishable(APARTMENTS, next, current.is_published);
    const changed = (Object.keys(next) as (keyof typeof next)[]).filter((key) => JSON.stringify(next[key]) !== JSON.stringify(current[key]));
    if (!changed.length) return;

    await client.query(
      `UPDATE apartments SET slug = $2, name = $3, location = $4, summary = $5, description = $6, apartment_type = $7, bedrooms = $8,
                             bathrooms = $9, max_guests = $10, facilities = $11, other_details = $12, is_published = $13, sort_order = $14
        WHERE id = $1`,
      [id, ...Object.values(next)]
    );
    const edits = changed.filter((key) => key !== 'is_published');
    if (edits.length) {
      const values = (source: typeof next) => Object.fromEntries(edits.map((key) => [key, source[key]]));
      await auditStay(client, actor, 'apartment.updated', 'apartment', id, { name: next.name, before: values(current), after: values(next) });
    }
    if (next.is_published !== current.is_published) {
      await auditStay(client, actor, next.is_published ? 'apartment.published' : 'apartment.unpublished', 'apartment', id, { name: next.name, slug: next.slug });
    }
  });
  return getAdminApartment(id);
}

export const apartmentImages = createStayImages(APARTMENTS, getAdminApartment);

export const apartmentRequests = createStayRequestAdmin(APARTMENTS, { auditPrefix: 'apartment_reservation' });
