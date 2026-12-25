import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ShowcaseDetail } from '@/components/stays/ShowcaseDetail';
import { getApartment } from '@/lib/content';
import { pageMetadata } from '@/lib/seo';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const apartment = await getApartment((await params).slug);
  if (!apartment) return { title: 'Page not found' };
  // These pages describe a style, not a real property, so they stay out of search results.
  return pageMetadata({ title: `${apartment.name} — Apartments`, description: apartment.summary, path: `/apartments/${apartment.slug}`, index: false });
}

export default async function ApartmentDetailPage({ params }: Props) {
  const apartment = await getApartment((await params).slug);
  if (!apartment) notFound();

  return (
    <ShowcaseDetail
      showcase={apartment}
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
