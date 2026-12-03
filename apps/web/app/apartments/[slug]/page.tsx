import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ApartmentDetailSections } from '@/components/stays/ApartmentDetailSections';
import { ApartmentGallery } from '@/components/stays/ApartmentGallery';
import { SpatialMetrics } from '@/components/stays/ApartmentCard';
import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Kicker } from '@/components/ui/Typography';
import { getApartmentArrangements, getDemoApartment } from '@/lib/content';

type Props = { params: Promise<{ slug: string }> };

async function findApartment(slug: string) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) notFound();
  const apartment = await getDemoApartment(slug);
  if (!apartment) notFound();
  return apartment;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const apartment = await getDemoApartment((await params).slug);
  return apartment
    ? { title: `${apartment.name} — Apartments`, description: apartment.summary }
    : { title: 'Apartment not found', robots: { index: false } };
}

export default async function ApartmentDetailPage({ params }: Props) {
  const apartment = await findApartment((await params).slug);
  const arrangements = await getApartmentArrangements();
  const arrangementLabel = arrangements.find((item) => item.id === apartment.arrangement)?.label ?? apartment.arrangement;
  const hasInteriors = Boolean(apartment.spaces?.length || apartment.amenities?.length);
  const sections = [
    { id: 'overview', label: 'The residence' },
    { id: 'layout', label: 'Layout' },
    ...(hasInteriors ? [{ id: 'interiors', label: 'Interiors' }] : []),
    ...(apartment.facilities?.length ? [{ id: 'facilities', label: 'Facilities' }] : []),
    ...(apartment.services?.length ? [{ id: 'services', label: 'Services' }] : []),
    { id: 'location', label: 'Location' },
    { id: 'arrangement', label: 'Arrangement' },
    ...(apartment.policyNotes?.length ? [{ id: 'policies', label: 'Policies' }] : [])
  ];

  return (
    <>
      <Container className="pb-8 pt-5 lg:pb-10 lg:pt-7">
        <nav aria-label="Breadcrumb" className="mb-4 text-xs text-ink-muted">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li><Link href="/apartments" className="hover:text-ink">Apartments</Link></li>
            <li aria-hidden>/</li>
            <li aria-current="page" className="text-ink">{apartment.name}</li>
          </ol>
        </nav>

        <section id="overview" aria-labelledby="apartment-title">
          <div className="relative overflow-hidden rounded-sm bg-ink">
            <ApartmentGallery images={apartment.images} label={apartment.name}>
              <div className="absolute inset-0 flex items-end bg-gradient-to-t from-black/85 via-black/20 to-transparent p-6 text-white sm:p-10 lg:p-14">
                <div className="max-w-3xl">
                  <p className="inline-flex border border-white/40 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-white">
                    Illustrative residence · not verified
                  </p>
                  <p className="mt-4 text-xs text-white/80">{apartment.locationLabel} · sample location</p>
                  <h1 id="apartment-title" className="mt-2 font-display text-4xl font-semibold leading-tight sm:text-5xl lg:text-6xl">
                    {apartment.name}
                  </h1>
                  <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">
                    {apartment.propertyCharacter}
                  </p>
                </div>
              </div>
            </ApartmentGallery>
          </div>

          <div className="grid grid-cols-1 gap-6 border-b border-hairline py-7 sm:py-9 lg:grid-cols-12 lg:items-end lg:gap-10">
            <div className="lg:col-span-7">
              <Kicker>Residential concept · illustrative</Kicker>
              <p className="mt-3 max-w-2xl font-display text-2xl leading-snug text-ink sm:text-3xl">
                {apartment.summary}
              </p>
            </div>
            <div className="lg:col-span-5">
              <SpatialMetrics apartment={apartment} />
              <div className="mt-5 flex flex-wrap gap-3 lg:justify-end">
                <ButtonLink href="#layout" variant="secondary">Explore the layout</ButtonLink>
                <ButtonLink href={`/apartments/${apartment.slug}/enquire?type=stay`} arrow>
                  Preview an enquiry
                </ButtonLink>
              </div>
            </div>
          </div>
          <p className="pt-3 text-xs leading-relaxed text-ink-subtle">
            Sample profile and licensed demonstration photographs only. Specifications, features, location, arrangement and policies are unverified; no rates or availability are provided.
          </p>
        </section>
      </Container>

      <nav aria-label="Residence sections" className="sticky top-[4.25rem] z-30 border-y border-hairline bg-canvas/95 backdrop-blur-sm">
        <Container>
          <ul className="flex gap-5 overflow-x-auto py-3 text-xs font-medium text-ink-muted sm:gap-7">
            {sections.map((section) => (
              <li key={section.id} className="shrink-0">
                <a href={`#${section.id}`} className="transition-colors hover:text-accent">{section.label}</a>
              </li>
            ))}
            <li className="shrink-0">
              <a href="#enquire" className="font-semibold text-accent">Enquiry preview</a>
            </li>
          </ul>
        </Container>
      </nav>

      <ApartmentDetailSections apartment={apartment} arrangementLabel={arrangementLabel} />
    </>
  );
}
