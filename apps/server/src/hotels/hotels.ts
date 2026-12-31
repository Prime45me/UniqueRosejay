import { pool } from '../db/client.js';
import { ApiError } from '../lib/http.js';
import { settings } from '../settings/settings.js';
import { hasHotelTables } from './tables.js';

/*
 * Public hotel listings. Only published hotels are returned, with what an administrator recorded for them.
 * There is no price or availability to return: none is stored.
 */

const image = (alias: string) =>
  `json_build_object('src', ${alias}.src, 'alt', ${alias}.alt, 'width', ${alias}.width, 'height', ${alias}.height, 'isIllustrative', ${alias}.is_illustrative)`;

interface PublicImage {
  src: string;
  alt: string;
  width: number;
  height: number;
  isIllustrative: boolean;
}

/** Closed until URJ approves its reservation rules and opens them in Settings (or with HOTEL_RESERVATIONS_ENABLED). */
export const reservationsOpen = () => settings().hotelReservationsOpen;

export async function listHotels() {
  if (!(await hasHotelTables())) return [];
  const { rows } = await pool.query<{ slug: string; name: string; location: string; summary: string; image: PublicImage | null }>(
    `SELECT h.slug, h.name, h.location, h.summary,
            (SELECT ${image('i')} FROM hotel_images i WHERE i.hotel_id = h.id ORDER BY i.sort_order, i.id LIMIT 1) AS image
       FROM hotels h
      WHERE h.is_published
      ORDER BY h.sort_order, h.name`
  );
  return rows;
}

export async function getHotel(slug: string) {
  if (!(await hasHotelTables())) throw ApiError.notFound('Hotel not found');
  const { rows } = await pool.query<{
    slug: string;
    name: string;
    location: string;
    summary: string;
    description: string;
    facilities: string[];
    images: PublicImage[];
    roomTypes: { id: string; name: string; description: string | null; maxGuests: number | null; features: string[] }[];
  }>(
    `SELECT h.slug, h.name, h.location, h.summary, h.description, h.facilities,
            coalesce((SELECT json_agg(${image('i')} ORDER BY i.sort_order, i.id) FROM hotel_images i WHERE i.hotel_id = h.id), '[]') AS images,
            coalesce((SELECT json_agg(json_build_object('id', r.id, 'name', r.name, 'description', r.description,
                                                        'maxGuests', r.max_guests, 'features', r.features)
                                      ORDER BY r.sort_order, r.name)
                        FROM hotel_room_types r WHERE r.hotel_id = h.id AND r.is_active), '[]') AS "roomTypes"
       FROM hotels h
      WHERE h.slug = $1 AND h.is_published`,
    [slug]
  );
  if (!rows[0]) throw ApiError.notFound('Hotel not found');
  return { ...rows[0], reservationsOpen: reservationsOpen() };
}
