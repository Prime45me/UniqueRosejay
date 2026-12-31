import type { StayDivision } from '@/lib/stays/types';

/** Names and addresses that differ between Hotels and Apartments pages. */
export const DIVISIONS: Record<StayDivision, { name: string; label: string; noun: string; basePath: string; api: string; slugField: string; contactHref: string; held: string }> = {
  hotel: {
    name: 'Hotels',
    label: 'Hotel',
    noun: 'hotel',
    basePath: '/hotels',
    api: '/hotel-reservations',
    slugField: 'hotelSlug',
    contactHref: '/contact?area=hotels',
    held: 'room'
  },
  apartment: {
    name: 'Apartments',
    label: 'Apartment',
    noun: 'apartment',
    basePath: '/apartments',
    api: '/apartment-reservations',
    slugField: 'apartmentSlug',
    contactHref: '/contact?area=apartments',
    held: 'apartment'
  }
};
