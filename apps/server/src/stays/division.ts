/*
 * Hotels and Apartments keep their records in tables of the same shape: <owner>s, <owner>_images,
 * <owner>_reservations and <owner>_reservation_status_history. Names used in SQL come only from these
 * constants, never from a request.
 */
export interface StayDivision {
  owner: 'hotel' | 'apartment';
  /** Name shown in messages. */
  label: 'Hotel' | 'Apartment';
  referencePrefix: 'URJ-HR-' | 'URJ-AR-';
  /** Start of each notification type, e.g. HOTEL_RESERVATION_RECEIVED. */
  event: 'HOTEL_RESERVATION' | 'APARTMENT_RESERVATION';
}

export const HOTELS: StayDivision = { owner: 'hotel', label: 'Hotel', referencePrefix: 'URJ-HR-', event: 'HOTEL_RESERVATION' };
export const APARTMENTS: StayDivision = { owner: 'apartment', label: 'Apartment', referencePrefix: 'URJ-AR-', event: 'APARTMENT_RESERVATION' };
