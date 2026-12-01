import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { HotelDetailSections } from '@/components/stays/HotelDetailSections';
import { HotelGallery } from '@/components/stays/HotelGallery';
import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { NoticePanel, DemoLabel } from '@/components/ui/Notice';
import { Kicker } from '@/components/ui/Typography';
import { getDemoHotels } from '@/lib/content';

type Props = { params: Promise<{ slug: string }> };

async function findHotel(slug: string) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) notFound();
  const hotel = (await getDemoHotels()).find((item) => item.slug === slug);
  if (!hotel) notFound();
  return hotel;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const hotel = (await getDemoHotels()).find((item) => item.slug === slug);
  return hotel
    ? { title: `${hotel.name} — Hotels`, description: hotel.summary }
    : { title: 'Hotel not found' };
}

export default async function HotelDetailPage({ params }: Props) {
  const hotel = await findHotel((await params).slug);
  const sections = [
    { id: 'overview', label: 'Overview' },
    { id: 'rooms', label: 'Rooms & suites' },
    ...(hotel.dining?.length ? [{ id: 'dining', label: 'Dining' }] : []),
    ...(hotel.wellness?.length ? [{ id: 'wellness', label: 'Wellness' }] : []),
    ...(hotel.eventVenues?.length ? [{ id: 'events', label: 'Meetings & events' }] : []),
    ...(hotel.services?.length ? [{ id: 'services', label: 'Guest services' }] : []),
    ...(hotel.offers?.length ? [{ id: 'offers', label: 'Offers' }] : []),
    ...(hotel.destination?.length ? [{ id: 'destination', label: 'Destination' }] : [])
  ];

  return (
    <>
      <Container className="pb-8 pt-6 lg:pb-12 lg:pt-8">
        <nav aria-label="Breadcrumb" className="mb-5 text-xs text-ink-muted">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li><Link href="/hotels" className="hover:text-ink">Hotels</Link></li>
            <li aria-hidden>/</li>
            <li aria-current="page" className="text-ink">{hotel.name}</li>
          </ol>
        </nav>

        <NoticePanel title="Demonstration property">
          This hotel, its room details, facilities and photography are illustrative. No rates, availability or reservations are provided.
        </NoticePanel>

        <div className="mt-7 grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-7">
            <HotelGallery images={hotel.images} label={hotel.name} />
          </div>
          <div className="rounded-sm border border-hairline bg-surface-elevated p-6 sm:p-8 lg:sticky lg:top-24 lg:col-span-5">
            <DemoLabel>Sample listing · not a verified URJ property</DemoLabel>
            <Kicker className="mt-4">URJ Hotels · Sample property</Kicker>
            <h1 className="mt-2 font-display text-4xl font-semibold leading-tight text-ink sm:text-5xl">{hotel.name}</h1>
            <p className="mt-3 text-xs font-medium text-accent">{hotel.locationLabel}</p>
            <p className="mt-4 text-sm leading-relaxed text-ink-muted">{hotel.description}</p>
            <p className="mt-4 border-t border-hairline pt-4 text-sm leading-relaxed text-ink-muted">{hotel.summary}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <ButtonLink href={`/hotels/${hotel.slug}/enquire?type=stay`} arrow>Enquire about a stay</ButtonLink>
              <ButtonLink href="#rooms" variant="secondary">Explore rooms</ButtonLink>
            </div>
            <p className="mt-4 text-xs text-ink-subtle">Rates and availability are not checked. Enquiry controls are a non-submitting preview.</p>
          </div>
        </div>
      </Container>

      <nav aria-label="Property sections" className="sticky top-[4.25rem] z-30 border-y border-hairline bg-canvas/95 backdrop-blur-sm">
        <Container>
          <ul className="flex gap-5 overflow-x-auto py-3 text-xs font-medium text-ink-muted sm:gap-7">
            {sections.map((section) => (
              <li key={section.id} className="shrink-0">
                <a href={`#${section.id}`} className="transition-colors hover:text-accent">{section.label}</a>
              </li>
            ))}
            <li className="shrink-0"><a href="#enquire" className="font-semibold text-accent">Enquire</a></li>
          </ul>
        </Container>
      </nav>

      <HotelDetailSections hotel={hotel} />
    </>
  );
}
