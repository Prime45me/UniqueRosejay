import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EnquiryPage } from '@/components/enquiry/EnquiryPage';
import { getHotel } from '@/lib/content';
import { getPublishedHotel } from '@/lib/hotels/api';

export const metadata: Metadata = { title: 'Enquiry — Hotels', robots: { index: false } };

export default async function HotelEnquiryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const hotel = (await getHotel(slug)) ?? (await getPublishedHotel(slug));
  if (!hotel) notFound();
  return (
    <EnquiryPage
      area="Hotels"
      name={hotel.name}
      backHref={`/hotels/${hotel.slug}`}
      intro="Share your question and how to reach you. This is an enquiry only: it does not check availability or reserve a room."
      placeholder="Tell us what you would like to know…"
    />
  );
}
