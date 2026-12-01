import type { Metadata } from 'next';
import Link from 'next/link';
import { ApartmentCard } from '@/components/stays/ApartmentCard';
import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { FilterTabs } from '@/components/ui/FilterTabs';
import { Media } from '@/components/ui/Media';
import { DemoLabel, NoticePanel } from '@/components/ui/Notice';
import { Kicker } from '@/components/ui/Typography';
import { getApartmentArrangements, getDemoApartments, isApartmentArrangement } from '@/lib/content';
import { IMAGES } from '@/lib/demo/images';

export const metadata: Metadata = {
  title: 'Apartments',
  description: 'Explore illustrative apartment profiles with sample layouts, interiors, facilities, and services.'
};

interface ApartmentsPageProps {
  searchParams: Promise<{ arrangement?: string | string[]; q?: string | string[] }>;
}

function firstParam(value?: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

function apartmentsHref(arrangement?: string, query?: string) {
  const params = new URLSearchParams();
  if (arrangement) params.set('arrangement', arrangement);
  if (query) params.set('q', query);
  const search = params.toString();
  return search ? `/apartments?${search}` : '/apartments';
}

export default async function ApartmentsPage({ searchParams }: ApartmentsPageProps) {
  const params = await searchParams;
  const requested = firstParam(params.arrangement);
  const active = isApartmentArrangement(requested) ? requested : undefined;
  const query = firstParam(params.q)?.trim() ?? '';

  const [arrangements, apartments] = await Promise.all([
    getApartmentArrangements(),
    getDemoApartments(active, query)
  ]);
  const labelFor = (id: string) => arrangements.find((arrangement) => arrangement.id === id)?.label ?? id;

  const tabs = [
    { label: 'All examples', href: apartmentsHref(undefined, query), active: !active },
    ...arrangements.map((arrangement) => ({
      label: arrangement.label,
      href: apartmentsHref(arrangement.id, query),
      active: arrangement.id === active
    }))
  ];

  return (
    <Container className="py-8 lg:py-12">
      <section className="grid grid-cols-1 items-stretch overflow-hidden rounded-sm border border-hairline bg-surface-elevated lg:grid-cols-12">
        <div className="flex flex-col justify-center p-6 sm:p-10 lg:col-span-5">
          <DemoLabel>Illustrative collection · no live listings</DemoLabel>
          <Kicker className="mt-4">URJ Apartments</Kicker>
          <h1 className="mt-2 font-display text-4xl font-semibold leading-tight text-ink sm:text-5xl">
            Space to settle in.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-ink-muted">
            Explore sample residence profiles, room details, and the practical questions that need answers before a
            home can be offered.
          </p>
          <ButtonLink href="#residences" variant="secondary" className="mt-6 w-fit">
            Explore the examples
          </ButtonLink>
        </div>
        <Media
          image={IMAGES.apartmentDemoSkylineLiving}
          frameClassName="h-64 sm:h-80 lg:col-span-7 lg:h-auto lg:min-h-[25rem]"
          sizes="(min-width: 1024px) 720px, 100vw"
          priority
        />
      </section>

      <NoticePanel title="These are demonstrations, not available URJ homes" className="mt-6">
        Property names, locations, photographs, layouts, measurements, features, rental categories, services, and
        policies are illustrative or unverified. No rates or availability are provided, and enquiry previews do not
        send or store information.
      </NoticePanel>

      <section id="residences" className="scroll-mt-24 pt-10">
        <div className="flex flex-col gap-5 border-b border-hairline pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <Kicker>Browse examples</Kicker>
            <h2 className="mt-2 text-3xl font-semibold text-ink sm:text-4xl">Find a starting point</h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-muted">
              Search the sample profiles or use a category to preview the discovery flow.
            </p>
          </div>
          <form action="/apartments" method="get" role="search" className="flex w-full max-w-xl flex-col gap-2 sm:flex-row">
            {active ? <input type="hidden" name="arrangement" value={active} /> : null}
            <label htmlFor="apartment-search" className="sr-only">Search sample apartments</label>
            <input
              id="apartment-search"
              name="q"
              type="search"
              defaultValue={query}
              placeholder="Search name, area, layout, or feature"
              className="min-h-11 min-w-0 flex-1 rounded-sm border border-hairline bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none focus:ring-1 focus:ring-ink"
            />
            <button
              type="submit"
              className="min-h-11 rounded-sm bg-ink px-5 text-xs font-semibold tracking-wide text-canvas transition-colors hover:bg-ink-hover"
            >
              Search
            </button>
            {query ? (
              <Link
                href={apartmentsHref(active)}
                className="inline-flex min-h-11 items-center justify-center px-2 text-xs font-medium text-ink-muted hover:text-ink"
              >
                Clear
              </Link>
            ) : null}
          </form>
        </div>

        <div className="pt-5">
          <FilterTabs label="Sample arrangement filters" tabs={tabs} />
          <p className="mt-3 text-xs text-ink-subtle">
            Arrangement categories are filter examples only; URJ offerings and terms have not been confirmed.
          </p>
        </div>

        {apartments.length === 0 ? (
          <div className="mt-8 rounded-sm border border-hairline bg-surface-elevated p-8 text-center sm:p-12">
            <p className="text-base font-semibold text-ink">No sample residences match that search</p>
            <p className="mt-1 text-sm text-ink-muted">Try another term or clear the current filters.</p>
            <ButtonLink href={apartmentsHref()} className="mt-5">
              Show all examples
            </ButtonLink>
          </div>
        ) : (
          <>
            <p className="mt-6 text-xs text-ink-subtle">
              {apartments.length} sample {apartments.length === 1 ? 'residence' : 'residences'}
            </p>
            <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3 lg:gap-7">
              {apartments.map((apartment) => (
                <ApartmentCard
                  key={apartment.slug}
                  apartment={apartment}
                  arrangementLabel={labelFor(apartment.arrangement)}
                />
              ))}
            </div>
          </>
        )}
      </section>
    </Container>
  );
}
