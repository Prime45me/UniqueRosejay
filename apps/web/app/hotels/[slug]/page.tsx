import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ShowcaseDetail } from '@/components/stays/ShowcaseDetail';
import { getHotel } from '@/lib/content';
import { pageMetadata } from '@/lib/seo';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const hotel = await getHotel((await params).slug);
  if (!hotel) return { title: 'Page not found' };
  // These pages describe a style, not a real property, so they stay out of search results.
  return pageMetadata({ title: `${hotel.name} — Hotels`, description: hotel.summary, path: `/hotels/${hotel.slug}`, index: false });
}

export default async function HotelDetailPage({ params }: Props) {
  const hotel = await getHotel((await params).slug);
  if (!hotel) notFound();

  return (
    <ShowcaseDetail
      showcase={hotel}
      division="Hotels"
      basePath="/hotels"
      spacesTitle="The feel of a stay"
      note="This page describes a style of stay rather than a specific hotel."
      enquiry={{
        title: 'Start a conversation',
        text: 'Ask about hospitality with URJ. An enquiry does not reserve a room, and bookings are not taken through this website.',
        cta: 'Send an enquiry'
      }}
    />
  );
}
