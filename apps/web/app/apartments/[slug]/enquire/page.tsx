import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EnquiryPage } from '@/components/enquiry/EnquiryPage';
import { getPublishedApartment } from '@/lib/apartments/api';
import { getApartment } from '@/lib/content';

export const metadata: Metadata = { title: 'Enquiry — Apartments', robots: { index: false } };

export default async function ApartmentEnquiryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const showcase = await getApartment(slug);
  const listing = await getPublishedApartment(slug).catch((error) => {
    if (showcase) return null;
    throw error;
  });
  const apartment = listing ?? showcase;
  if (!apartment) notFound();
  return (
    <EnquiryPage
      area="Apartments"
      name={apartment.name}
      backHref={`/apartments/${apartment.slug}`}
      intro={
        listing?.reservationsOpen
          ? 'Share your question and how to reach you. This is an enquiry only: it does not check availability or reserve a home.'
          : 'All URJ apartments are currently occupied. You are welcome to ask a general question; an enquiry does not reserve a home.'
      }
      placeholder="Tell us what you would like to know…"
    />
  );
}
