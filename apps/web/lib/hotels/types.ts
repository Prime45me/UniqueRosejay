import type { ListingDetail, ListingSummary, StayRequest } from '@/lib/stays/types';

/* Hotels API contract (apps/server/src/hotels). */

export type HotelSummary = ListingSummary;

export interface HotelRoomType {
  id: string;
  name: string;
  description: string | null;
  maxGuests: number | null;
  features: string[];
}

export interface HotelDetail extends ListingDetail {
  roomTypes: HotelRoomType[];
}

export interface HotelReservation extends StayRequest {
  hotel: { name: string; slug: string | null };
  roomType: string | null;
}
