import type { SiteImage } from '@/lib/types';

/* Shared by the Hotels and Apartments API contracts. Neither has price or availability fields: URJ has supplied none. */

export type StayDivision = 'hotel' | 'apartment';

export interface StayImage extends SiteImage {
  /** True unless URJ has stated that the photograph shows the property. */
  isIllustrative: boolean;
}

export interface ListingSummary {
  slug: string;
  name: string;
  location: string;
  summary: string;
  image: StayImage | null;
}

export interface ListingDetail extends Omit<ListingSummary, 'image'> {
  description: string;
  facilities: string[];
  images: StayImage[];
  reservationsOpen: boolean;
}

export type ReservationStatus = 'REQUESTED' | 'IN_REVIEW' | 'CONFIRMED' | 'DECLINED' | 'CANCELLED';

export interface StayRequest {
  reference: string;
  status: ReservationStatus;
  checkIn: string;
  checkOut: string;
  guests: number;
  contact: { name: string; email: string; phone: string };
  specialRequests: string | null;
  createdAt: string;
}
