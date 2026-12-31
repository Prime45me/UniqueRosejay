import { ApiError } from '../lib/http.js';
import { APARTMENTS } from '../stays/division.js';
import { capacityError, createStayRequest, readStayRequest } from '../stays/requests.js';
import { apartmentReservationsOpen } from './apartments.js';
import type { CreateApartmentReservationBody } from './schemas.js';
import { hasApartmentTables } from './tables.js';

/* Apartment reservation requests. See stays/requests.ts for what a request is and how it is protected. */

export async function assertApartmentReservationsOpen() {
  if (!apartmentReservationsOpen() || !(await hasApartmentTables())) {
    throw new ApiError(403, 'RESERVATIONS_CLOSED', 'Reservation requests are not open yet. Please send an enquiry instead.');
  }
}

export const createApartmentReservation = (body: CreateApartmentReservationBody) =>
  createStayRequest(APARTMENTS, body, async (client) => {
    // The share lock keeps the apartment published until the request is recorded.
    const { rows } = await client.query<{ id: string; name: string; max_guests: number | null }>(
      'SELECT id, name, max_guests FROM apartments WHERE slug = $1 AND is_published FOR SHARE',
      [body.apartmentSlug]
    );
    const apartment = rows[0];
    if (!apartment) throw ApiError.notFound('This apartment is not listed');
    if (apartment.max_guests !== null && body.guests > apartment.max_guests) throw capacityError(apartment.name, apartment.max_guests);
    return { apartment_id: apartment.id, apartment_name: apartment.name };
  });

export async function getApartmentReservation(reference: string, accessToken: string | undefined) {
  if (!(await hasApartmentTables())) throw ApiError.notFound('Reservation request not found');
  const { row, request } = await readStayRequest(APARTMENTS, reference, accessToken);
  return { ...request, apartment: { name: row.apartment_name, slug: row.listing_slug } };
}
