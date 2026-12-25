import type { MetadataRoute } from 'next';
import { getStoreCategories } from '@/lib/content';
import { COLLECTIONS, collectionHref } from '@/lib/store/collections';
import { POLICY_NAV, PRIMARY_NAV, SITE_URL } from '@/lib/site';

/**
 * Sitemap entries must be absolute, so the list stays empty until NEXT_PUBLIC_SITE_URL is set. Sample hotel and
 * apartment pages are left out because they do not describe real properties (see app/hotels/[slug]/page.tsx).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!SITE_URL) return [];
  const categories = await getStoreCategories();
  return [
    '',
    ...PRIMARY_NAV.map((item) => item.href),
    ...categories.map((category) => `/store?category=${category.slug}`),
    ...COLLECTIONS.map((collection) => collectionHref(collection.slug)),
    ...POLICY_NAV.map((item) => item.href)
  ].map((path) => ({ url: `${SITE_URL}${path}` }));
}
