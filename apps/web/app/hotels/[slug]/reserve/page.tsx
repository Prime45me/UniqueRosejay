import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ReservationForm } from '@/components/stays/ReservationForm';
import { Container } from '@/components/ui/Container';
import { Kicker } from '@/components/ui/Typography';
import { getPublishedHotel } from '@/lib/hotels/api';

export const metadata: Metadata = { title: 'Request a reservation — Hotels', robots: { index: false } };

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ room?: string | string[] }> };

export default async function ReservePage({ params, searchParams }: Props) {
  const hotel = await getPublishedHotel((await params).slug);
  if (!hotel) notFound();
  if (!hotel.reservationsOpen) redirect(`/hotels/${hotel.slug}/enquire`);
  const { room } = await searchParams;

  return (
    <Container className="py-10 lg:py-14">
      <Link href={`/hotels/${hotel.slug}`} className="text-xs font-medium text-ink-muted hover:text-ink">
        ← Back to {hotel.name}
      </Link>
      <Kicker className="mt-6">Hotels</Kicker>
      <h1 className="mt-2 break-words text-4xl font-semibold text-ink sm:text-5xl">Request a stay at {hotel.name}</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-muted">
        Tell us when you would like to stay. URJ will reply about availability, the rate and the terms before anything is confirmed.
      </p>
      <ReservationForm
        division="hotel"
        listing={{ slug: hotel.slug, name: hotel.name }}
        rooms={hotel.roomTypes}
        initialRoom={hotel.roomTypes.some((option) => option.id === room) ? String(room) : ''}
        today={new Date().toISOString().slice(0, 10)}
      />
    </Container>
  );
}
