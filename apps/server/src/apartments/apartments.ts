import { pool } from '../db/client.js';
import { ApiError } from '../lib/http.js';
import { settings } from '../settings/settings.js';
import { hasApartmentTables } from './tables.js';

/*
 * Public apartment listings. Only published apartments are returned, with what an administrator recorded for
 * them; a detail nobody has verified is null. There is no price or availability to return: none is stored.
 */

const IMAGE = `json_build_object('src', i.src, 'alt', i.alt, 'width', i.width, 'height', i.height, 'isIllustrative', i.is_illustrative)`;
const SUMMARY = `a.slug, a.name, a.location, a.summary, a.apartment_type AS "apartmentType", a.bedrooms, a.bathrooms, a.max_guests AS "maxGuests"`;

/** Closed until URJ approves its arrangements and opens them in Settings (or with APARTMENT_RESERVATIONS_ENABLED). */
export const apartmentReservationsOpen = () => settings().apartmentReservationsOpen;

export async function listApartments() {
  if (!(await hasApartmentTables())) return [];
  const { rows } = await pool.query(
    `SELECT ${SUMMARY},
            (SELECT ${IMAGE} FROM apartment_images i WHERE i.apartment_id = a.id ORDER BY i.sort_order, i.id LIMIT 1) AS image
       FROM apartments a
      WHERE a.is_published
      ORDER BY a.sort_order, a.name`
  );
  return rows;
}

export async function getApartment(slug: string) {
  if (!(await hasApartmentTables())) throw ApiError.notFound('Apartment not found');
  const { rows } = await pool.query(
    `SELECT ${SUMMARY}, a.description, a.facilities, a.other_details AS "otherDetails",
            coalesce((SELECT json_agg(${IMAGE} ORDER BY i.sort_order, i.id) FROM apartment_images i WHERE i.apartment_id = a.id), '[]') AS images
       FROM apartments a
      WHERE a.slug = $1 AND a.is_published`,
    [slug]
  );
  if (!rows[0]) throw ApiError.notFound('Apartment not found');
  return { ...rows[0], reservationsOpen: apartmentReservationsOpen() };
}
