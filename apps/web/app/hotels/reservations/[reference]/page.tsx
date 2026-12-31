import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ReservationReceipt } from '@/components/stays/ReservationReceipt';
import type { HotelReservation } from '@/lib/hotels/types';
import { getStayRequest } from '@/lib/stays/api';

export const metadata: Metadata = { title: 'Reservation request — Hotels', robots: { index: false } };

export default async function HotelReservationPage({ params }: { params: Promise<{ reference: string }> }) {
  const stay = await getStayRequest<HotelReservation>('hotel', (await params).reference);
  if (!stay) notFound();
  return <ReservationReceipt division="hotel" stay={stay} listing={stay.hotel} extraRows={[['Accommodation', stay.roomType ?? 'No preference']]} />;
}
