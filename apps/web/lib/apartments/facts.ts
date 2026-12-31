import type { ApartmentFacts } from '@/lib/apartments/types';
import { plural } from '@/lib/stays/format';

/** Only what URJ has recorded, ready to show. */
export function apartmentFacts({ apartmentType, bedrooms, bathrooms, maxGuests }: ApartmentFacts): { label: string; value: string }[] {
  return [
    { label: 'Type', value: apartmentType },
    { label: 'Bedrooms', value: bedrooms === 0 ? 'Studio' : bedrooms },
    { label: 'Bathrooms', value: bathrooms || null },
    { label: 'Guests', value: maxGuests && `Up to ${maxGuests}` }
  ].flatMap(({ label, value }) => (value === null ? [] : [{ label, value: String(value) }]));
}

/** One line for a card, e.g. "2 bedrooms · 1 bathroom · Up to 4 guests". */
export function apartmentFactLine({ bedrooms, bathrooms, maxGuests }: ApartmentFacts) {
  return [
    bedrooms === 0 ? 'Studio' : bedrooms && plural(bedrooms, 'bedroom'),
    bathrooms && plural(bathrooms, 'bathroom'),
    maxGuests && `Up to ${plural(maxGuests, 'guest')}`
  ]
    .filter(Boolean)
    .join(' · ');
}
