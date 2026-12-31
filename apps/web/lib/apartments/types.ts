import type { ListingDetail, ListingSummary, StayRequest } from '@/lib/stays/types';

/* Apartments API contract (apps/server/src/apartments). Null means that URJ has not verified the detail. */

export interface ApartmentFacts {
  apartmentType: string | null;
  /** Zero describes a studio. */
  bedrooms: number | null;
  bathrooms: number | null;
  maxGuests: number | null;
}

export type ApartmentSummary = ListingSummary & ApartmentFacts;

export interface ApartmentDetail extends ListingDetail, ApartmentFacts {
  otherDetails: string | null;
}

export interface ApartmentReservation extends StayRequest {
  apartment: { name: string; slug: string | null };
}
