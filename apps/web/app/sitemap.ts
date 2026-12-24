import type { MetadataRoute } from 'next';
import { getApartments, getHotels, getStoreCategories } from '@/lib/content';
import { COLLECTIONS, collectionHref } from '@/lib/store/collections';
import { POLICY_NAV, PRIMARY_NAV, SITE_URL } from '@/lib/site';

/** Sitemap entries must be absolute, so the list stays empty until NEXT_PUBLIC_SITE_URL is set. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!SITE_URL) return [];
  const [categories, hotels, apartments] = await Promise.all([getStoreCategories(), getHotels(), getApartments()]);
  return [
    '',
    ...PRIMARY_NAV.map((item) => item.href),
    ...categories.map((category) => `/store?category=${category.slug}`),
    ...COLLECTIONS.map((collection) => collectionHref(collection.slug)),
    ...hotels.map((hotel) => `/hotels/${hotel.slug}`),
    ...apartments.map((apartment) => `/apartments/${apartment.slug}`),
    ...POLICY_NAV.map((item) => item.href)
  ].map((path) => ({ url: `${SITE_URL}${path}` }));
}
