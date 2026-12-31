import { ApiError } from '../lib/http.js';
import { HOTELS } from '../stays/division.js';
import { capacityError, createStayRequest, readStayRequest } from '../stays/requests.js';
import { reservationsOpen } from './hotels.js';
import type { CreateReservationBody } from './schemas.js';
import { hasHotelTables } from './tables.js';

/* Hotel reservation requests. See stays/requests.ts for what a request is and how it is protected. */

export async function assertReservationsOpen() {
  if (!reservationsOpen() || !(await hasHotelTables())) {
    throw new ApiError(403, 'RESERVATIONS_CLOSED', 'Reservation requests are not open yet. Please send an enquiry instead.');
  }
}

export const createReservation = (body: CreateReservationBody) =>
  createStayRequest(HOTELS, body, async (client) => {
    // Share locks keep the hotel published and the category active until the request is recorded.
    const hotel = (
      await client.query<{ id: string; name: string }>('SELECT id, name FROM hotels WHERE slug = $1 AND is_published FOR SHARE', [body.hotelSlug])
    ).rows[0];
    if (!hotel) throw ApiError.notFound('This hotel is not available');

    let room: { id: string; name: string; max_guests: number | null } | undefined;
    if (body.roomTypeId) {
      room = (
        await client.query<{ id: string; name: string; max_guests: number | null }>(
          'SELECT id, name, max_guests FROM hotel_room_types WHERE id = $1 AND hotel_id = $2 AND is_active FOR SHARE',
          [body.roomTypeId, hotel.id]
        )
      ).rows[0];
      if (!room) {
        throw ApiError.badRequest('This accommodation option is no longer offered. Please choose another.', [
          { path: 'roomTypeId', message: 'This option is no longer offered' }
        ]);
      }
      if (room.max_guests !== null && body.guests > room.max_guests) throw capacityError(room.name, room.max_guests);
    }
    return { hotel_id: hotel.id, hotel_name: hotel.name, room_type_id: room?.id ?? null, room_type_name: room?.name ?? null };
  });

export async function getReservation(reference: string, accessToken: string | undefined) {
  if (!(await hasHotelTables())) throw ApiError.notFound('Reservation request not found');
  const { row, request } = await readStayRequest(HOTELS, reference, accessToken);
  return { ...request, hotel: { name: row.hotel_name, slug: row.listing_slug }, roomType: row.room_type_name };
}
