import { connection } from 'next/server';
import { StoreProductCard } from '@/components/store/StoreProductCard';
import { ArrowLink } from '@/components/ui/Button';
import { SectionHeader } from '@/components/ui/Typography';
import { FRONTEND_ONLY } from '@/lib/deployment';
import { storeGet } from '@/lib/store/api';
import type { ProductSummary } from '@/lib/store/types';

/**
 * Products on sale in the Store category behind a section page, shown before its enquiry-only photographs.
 * Products carry a category but not a section (women, men…), so the heading names the category. Renders
 * nothing when there are none or the API cannot be reached, so the page around it always works.
 */
export async function BuyableProducts({ category, className = '' }: { category: string; className?: string }) {
  if (FRONTEND_ONLY) return null;
  // Read per visit, never at build time, so a product appears as soon as it is published.
  await connection();
  const products = await storeGet<ProductSummary[]>(`/products?category=${encodeURIComponent(category)}&sort=newest&pageSize=4`)
    .then((response) => response.data)
    .catch(() => []);
  if (!products.length) return null;

  return (
    <section aria-label="Buy online" className={className}>
      <SectionHeader
        kicker="Buy online"
        title={products[0].category.name}
        action={<ArrowLink href={`/store?category=${encodeURIComponent(category)}`}>See all</ArrowLink>}
      />
      <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {products.map((product) => (
          <StoreProductCard key={product.id} product={product} />
        ))}
      </div>
    </section>
  );
}
