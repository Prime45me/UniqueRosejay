import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EnquiryPage } from '@/components/enquiry/EnquiryPage';
import { getApartment } from '@/lib/content';

export const metadata: Metadata = { title: 'Enquiry — Apartments', robots: { index: false } };

export default async function ApartmentEnquiryPage({ params }: { params: Promise<{ slug: string }> }) {
  const apartment = await getApartment((await params).slug);
  if (!apartment) notFound();
  return (
    <EnquiryPage
      area="Apartments"
      name={apartment.name}
      backHref={`/apartments/${apartment.slug}`}
      intro="All URJ apartments are currently occupied. You are welcome to ask a general question; an enquiry does not reserve a home."
      placeholder="Tell us what you would like to know…"
    />
  );
}
