import type { SiteImage } from '@/lib/types';

/* Hotels API contract (apps/server/src/hotels). It has no price or availability fields: URJ has supplied none. */

export interface HotelImage extends SiteImage {
  /** True unless URJ has stated that the photograph shows this hotel. */
  isIllustrative: boolean;
}

export interface HotelSummary {
  slug: string;
  name: string;
  location: string;
  summary: string;
  image: HotelImage | null;
}

export interface HotelRoomType {
  id: string;
  name: string;
  description: string | null;
  maxGuests: number | null;
  features: string[];
}

export interface HotelDetail extends Omit<HotelSummary, 'image'> {
  description: string;
  facilities: string[];
  images: HotelImage[];
  roomTypes: HotelRoomType[];
  reservationsOpen: boolean;
}

export type ReservationStatus = 'REQUESTED' | 'IN_REVIEW' | 'CONFIRMED' | 'DECLINED' | 'CANCELLED';

export interface HotelReservation {
  reference: string;
  status: ReservationStatus;
  hotel: { name: string; slug: string | null };
  roomType: string | null;
  checkIn: string;
  checkOut: string;
  guests: number;
  contact: { name: string; email: string; phone: string };
  specialRequests: string | null;
  createdAt: string;
}
