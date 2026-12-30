import { cache } from 'react';
import type { HotelDetail, HotelSummary } from '@/lib/hotels/types';
import { apiGet, StoreApiError } from '@/lib/store/api';

/**
 * Published hotels. Empty when there are none, and when the website runs without the API or cannot reach it,
 * so the Hotels page falls back to its showcase.
 */
export async function getPublishedHotels(): Promise<{ hotels: HotelSummary[]; reservationsOpen: boolean }> {
  try {
    const { data, meta } = await apiGet<HotelSummary[], { reservationsOpen: boolean }>('/hotels');
    return { hotels: data, reservationsOpen: meta.reservationsOpen };
  } catch (error) {
    if (error instanceof StoreApiError) return { hotels: [], reservationsOpen: false };
    throw error;
  }
}

/** One published hotel, or null when it does not exist. Shared by a page and its metadata. */
export const getPublishedHotel = cache(async (slug: string): Promise<HotelDetail | null> => {
  try {
    return (await apiGet<HotelDetail>(`/hotels/${encodeURIComponent(slug)}`)).data;
  } catch (error) {
    if (error instanceof StoreApiError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
});
