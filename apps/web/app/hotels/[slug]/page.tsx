import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { HotelDetailView } from '@/components/hotels/HotelDetailView';
import { ShowcaseDetail } from '@/components/stays/ShowcaseDetail';
import { getHotel } from '@/lib/content';
import { getPublishedHotel } from '@/lib/hotels/api';
import { pageMetadata } from '@/lib/seo';
import { StoreApiError } from '@/lib/store/api';

type Props = { params: Promise<{ slug: string }> };

/** A published hotel, or a showcase page. Showcase pages stay available when the API cannot be reached. */
async function load(slug: string) {
  const showcase = await getHotel(slug);
  const hotel = await getPublishedHotel(slug).catch((error) => {
    if (showcase && error instanceof StoreApiError) return null;
    throw error;
  });
  return { hotel, showcase };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { hotel, showcase } = await load((await params).slug);
  if (hotel) return pageMetadata({ title: `${hotel.name} — Hotels`, description: hotel.summary, path: `/hotels/${hotel.slug}` });
  if (!showcase) return { title: 'Page not found' };
  // These pages describe a style, not a real property, so they stay out of search results.
  return pageMetadata({ title: `${showcase.name} — Hotels`, description: showcase.summary, path: `/hotels/${showcase.slug}`, index: false });
}

export default async function HotelDetailPage({ params }: Props) {
  const { hotel, showcase } = await load((await params).slug);
  if (hotel) return <HotelDetailView hotel={hotel} />;
  if (!showcase) notFound();

  return (
    <ShowcaseDetail
      showcase={showcase}
      division="Hotels"
      basePath="/hotels"
      spacesTitle="The feel of a stay"
      note="This page describes a style of stay rather than a specific hotel."
      enquiry={{
        title: 'Start a conversation',
        text: 'Ask about hospitality with URJ. An enquiry does not reserve a room, and bookings are not taken through this page.',
        cta: 'Send an enquiry'
      }}
    />
  );
}
