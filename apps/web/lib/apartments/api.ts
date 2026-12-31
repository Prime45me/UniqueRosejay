import { cache } from 'react';
import type { ApartmentDetail, ApartmentSummary } from '@/lib/apartments/types';
import { apiGet, StoreApiError } from '@/lib/store/api';

/**
 * Published apartments. Empty when there are none, and when the website runs without the API or cannot reach it,
 * so the Apartments page falls back to its showcase. Shared by the page and its metadata.
 */
export const getPublishedApartments = cache(async (): Promise<{ apartments: ApartmentSummary[]; reservationsOpen: boolean }> => {
  try {
    const { data, meta } = await apiGet<ApartmentSummary[], { reservationsOpen: boolean }>('/apartments');
    return { apartments: data, reservationsOpen: meta.reservationsOpen };
  } catch (error) {
    if (error instanceof StoreApiError) return { apartments: [], reservationsOpen: false };
    throw error;
  }
});

/** One published apartment, or null when it does not exist. Shared by a page and its metadata. */
export const getPublishedApartment = cache(async (slug: string): Promise<ApartmentDetail | null> => {
  try {
    return (await apiGet<ApartmentDetail>(`/apartments/${encodeURIComponent(slug)}`)).data;
  } catch (error) {
    if (error instanceof StoreApiError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
});
