import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ApartmentDetailSections } from '@/components/stays/ApartmentDetailSections';
import { ApartmentGallery } from '@/components/stays/ApartmentGallery';
import { SpatialMetrics } from '@/components/stays/ApartmentCard';
import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { DemoLabel, NoticePanel } from '@/components/ui/Notice';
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
    { id: 'overview', label: 'Overview' },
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
      <Container className="pb-8 pt-6 lg:pb-12 lg:pt-8">
        <nav aria-label="Breadcrumb" className="mb-5 text-xs text-ink-muted">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li><Link href="/apartments" className="hover:text-ink">Apartments</Link></li>
            <li aria-hidden>/</li>
            <li aria-current="page" className="text-ink">{apartment.name}</li>
          </ol>
        </nav>

        <NoticePanel title="Illustrative profile · not an available property">
          Names, locations, photographs, dimensions, features, arrangements, services, and policies are sample or
          unverified. No rates or live availability are provided.
        </NoticePanel>

        <div className="mt-7 grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-7">
            <ApartmentGallery images={apartment.images} label={apartment.name} />
          </div>
          <div className="rounded-sm border border-hairline bg-surface-elevated p-6 sm:p-8 lg:sticky lg:top-24 lg:col-span-5">
            <DemoLabel>Sample listing · not a verified URJ residence</DemoLabel>
            <Kicker className="mt-4">URJ Apartments · Sample residence</Kicker>
            <h1 className="mt-2 font-display text-4xl font-semibold leading-tight text-ink sm:text-5xl">
              {apartment.name}
            </h1>
            <p className="mt-3 text-xs font-medium text-accent">{apartment.locationLabel} · sample location</p>
            <p className="mt-4 text-sm leading-relaxed text-ink-muted">{apartment.propertyCharacter}</p>
            <p className="mt-4 border-t border-hairline pt-4 text-sm leading-relaxed text-ink-muted">{apartment.summary}</p>
            <div className="mt-5">
              <SpatialMetrics apartment={apartment} />
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <ButtonLink href={`/apartments/${apartment.slug}/enquire?type=stay`} arrow>
                Preview an enquiry
              </ButtonLink>
              <ButtonLink href="#layout" variant="secondary">
                Explore the layout
              </ButtonLink>
            </div>
            <p className="mt-4 text-xs text-ink-subtle">
              Enquiry inputs are disabled. Nothing is submitted, stored, booked, or checked.
            </p>
          </div>
        </div>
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
              <a href="#enquire" className="font-semibold text-accent">Enquire</a>
            </li>
          </ul>
        </Container>
      </nav>

      <ApartmentDetailSections apartment={apartment} arrangementLabel={arrangementLabel} />
    </>
  );
}
