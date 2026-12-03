import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { HotelDetailSections } from '@/components/stays/HotelDetailSections';
import { HotelGallery } from '@/components/stays/HotelGallery';
import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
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
    { id: 'overview', label: 'The property' },
    { id: 'location', label: 'Location' },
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
      <Container className="pb-8 pt-5 lg:pb-10 lg:pt-7">
        <nav aria-label="Breadcrumb" className="mb-4 text-xs text-ink-muted">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li><Link href="/hotels" className="hover:text-ink">Hotels</Link></li>
            <li aria-hidden>/</li>
            <li aria-current="page" className="text-ink">{hotel.name}</li>
          </ol>
        </nav>

        <section id="overview" aria-labelledby="hotel-title">
          <div className="relative overflow-hidden rounded-sm bg-ink">
            <HotelGallery images={hotel.images} label={hotel.name}>
              <div className="absolute inset-0 flex items-end bg-gradient-to-t from-black/85 via-black/20 to-transparent p-6 text-white sm:p-10 lg:p-14">
                <div className="max-w-3xl">
                  <p className="inline-flex border border-white/40 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-white">
                    Demonstration property · not verified
                  </p>
                  <p className="mt-4 text-xs text-white/80">{hotel.locationLabel} · sample location</p>
                  <h1 id="hotel-title" className="mt-2 font-display text-4xl font-semibold leading-tight sm:text-5xl lg:text-6xl">
                    {hotel.name}
                  </h1>
                  <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">
                    {hotel.description}
                  </p>
                </div>
              </div>
            </HotelGallery>
          </div>

          <div className="grid grid-cols-1 gap-6 border-b border-hairline py-7 sm:py-9 lg:grid-cols-12 lg:items-end lg:gap-10">
            <div className="lg:col-span-8">
              <Kicker>Property character · illustrative</Kicker>
              <p className="mt-3 max-w-3xl font-display text-2xl leading-snug text-ink sm:text-3xl">
                {hotel.propertyCharacter}
              </p>
            </div>
            <div className="flex flex-wrap gap-3 lg:col-span-4 lg:justify-end">
              <ButtonLink href="#rooms" variant="secondary">Explore rooms</ButtonLink>
              <ButtonLink href={`/hotels/${hotel.slug}/enquire?type=stay`} arrow>
                Preview an enquiry
              </ButtonLink>
            </div>
          </div>
          <p className="pt-3 text-xs leading-relaxed text-ink-subtle">
            Sample profile and licensed demonstration photographs only. Property details, facilities, location and services are unverified; no rates or availability are provided.
          </p>
        </section>
      </Container>

      <nav aria-label="Property sections" className="sticky top-[4.25rem] z-30 border-y border-hairline bg-canvas/95 backdrop-blur-sm">
        <Container>
          <ul className="flex gap-5 overflow-x-auto py-3 text-xs font-medium text-ink-muted sm:gap-7">
            {sections.map((section) => (
              <li key={section.id} className="shrink-0">
                <a href={`#${section.id}`} className="transition-colors hover:text-accent">{section.label}</a>
              </li>
            ))}
            <li className="shrink-0"><a href="#enquire" className="font-semibold text-accent">Enquiry preview</a></li>
          </ul>
        </Container>
      </nav>

      <HotelDetailSections hotel={hotel} />
    </>
  );
}
