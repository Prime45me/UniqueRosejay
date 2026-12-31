import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ReservationForm } from '@/components/stays/ReservationForm';
import { Container } from '@/components/ui/Container';
import { Kicker } from '@/components/ui/Typography';
import { getPublishedApartment } from '@/lib/apartments/api';

export const metadata: Metadata = { title: 'Request a reservation — Apartments', robots: { index: false } };

export default async function ReserveApartmentPage({ params }: { params: Promise<{ slug: string }> }) {
  const apartment = await getPublishedApartment((await params).slug);
  if (!apartment) notFound();
  if (!apartment.reservationsOpen) redirect(`/apartments/${apartment.slug}/enquire`);

  return (
    <Container className="py-10 lg:py-14">
      <Link href={`/apartments/${apartment.slug}`} className="text-xs font-medium text-ink-muted hover:text-ink">
        ← Back to {apartment.name}
      </Link>
      <Kicker className="mt-6">Apartments</Kicker>
      <h1 className="mt-2 break-words text-4xl font-semibold text-ink sm:text-5xl">Request a stay at {apartment.name}</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-muted">
        Tell us when you would like to stay. URJ will reply about availability, the rate and the terms before anything is confirmed.
      </p>
      <ReservationForm
        division="apartment"
        listing={{ slug: apartment.slug, name: apartment.name, maxGuests: apartment.maxGuests }}
        today={new Date().toISOString().slice(0, 10)}
      />
    </Container>
  );
}
