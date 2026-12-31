import type { IconName } from '@/components/ui/Icon';
import type { StayDivision } from '@/lib/stays/types';

/** Names and addresses that differ between the Hotels and Apartments administration. */
export const ADMIN_STAYS: Record<StayDivision, { name: string; label: string; noun: string; withArticle: string; held: string; path: string; publicPath: string; api: string; requestsApi: string; manage: string; icon: IconName }> = {
  hotel: {
    name: 'Hotels',
    label: 'Hotel',
    noun: 'hotel',
    withArticle: 'a hotel',
    held: 'room',
    path: '/admin/hotels',
    publicPath: '/hotels',
    api: '/hotels',
    requestsApi: '/hotel-reservations',
    manage: 'hotels:manage',
    icon: 'bed'
  },
  apartment: {
    name: 'Apartments',
    label: 'Apartment',
    noun: 'apartment',
    withArticle: 'an apartment',
    held: 'apartment',
    path: '/admin/apartments',
    publicPath: '/apartments',
    api: '/apartments',
    requestsApi: '/apartment-reservations',
    manage: 'apartments:manage',
    icon: 'building'
  }
};
