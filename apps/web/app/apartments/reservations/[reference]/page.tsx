import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ReservationReceipt } from '@/components/stays/ReservationReceipt';
import type { ApartmentReservation } from '@/lib/apartments/types';
import { getSiteDetails } from '@/lib/siteDetails';
import { getStayRequest } from '@/lib/stays/api';

export const metadata: Metadata = { title: 'Reservation request — Apartments', robots: { index: false } };

export default async function ApartmentReservationPage({ params }: { params: Promise<{ reference: string }> }) {
  const stay = await getStayRequest<ApartmentReservation>('apartment', (await params).reference);
  if (!stay) notFound();
  return <ReservationReceipt emailsOn={(await getSiteDetails()).orderEmailsOpen} division="apartment" stay={stay} listing={stay.apartment} />;
}
