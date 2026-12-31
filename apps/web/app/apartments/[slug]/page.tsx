import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ApartmentDetailView } from '@/components/apartments/ApartmentDetailView';
import { ShowcaseDetail } from '@/components/stays/ShowcaseDetail';
import { getPublishedApartment } from '@/lib/apartments/api';
import { getApartment } from '@/lib/content';
import { pageMetadata } from '@/lib/seo';
import { StoreApiError } from '@/lib/store/api';

type Props = { params: Promise<{ slug: string }> };

/** A published apartment, or a showcase page. Showcase pages stay available when the API cannot be reached. */
async function load(slug: string) {
  const showcase = await getApartment(slug);
  const apartment = await getPublishedApartment(slug).catch((error) => {
    if (showcase && error instanceof StoreApiError) return null;
    throw error;
  });
  return { apartment, showcase };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { apartment, showcase } = await load((await params).slug);
  if (apartment) return pageMetadata({ title: `${apartment.name} — Apartments`, description: apartment.summary, path: `/apartments/${apartment.slug}` });
  if (!showcase) return { title: 'Page not found' };
  // These pages describe a style, not a real property, so they stay out of search results.
  return pageMetadata({ title: `${showcase.name} — Apartments`, description: showcase.summary, path: `/apartments/${showcase.slug}`, index: false });
}

export default async function ApartmentDetailPage({ params }: Props) {
  const { apartment, showcase } = await load((await params).slug);
  if (apartment) return <ApartmentDetailView apartment={apartment} />;
  if (!showcase) notFound();

  return (
    <ShowcaseDetail
      showcase={showcase}
      division="Apartments"
      basePath="/apartments"
      spacesTitle="Room by room"
      note="This page describes a style of interior rather than a specific apartment."
      aside={
        <p className="mt-6 border-t border-hairline pt-5 text-sm leading-relaxed text-ink-muted">
          <span className="font-semibold text-ink">Currently fully occupied.</span> URJ has no apartments to let at present.
        </p>
      }
      enquiry={{
        title: 'A question about Apartments?',
        text: 'General enquiries are welcome. Sending one does not reserve a home or place you on a waiting list.',
        cta: 'Send an enquiry'
      }}
    />
  );
}
