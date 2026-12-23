import type { Metadata } from 'next';
import Link from 'next/link';
import { ApartmentCard } from '@/components/stays/ApartmentCard';
import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { FilterTabs } from '@/components/ui/FilterTabs';
import { Media } from '@/components/ui/Media';
import { Kicker } from '@/components/ui/Typography';
import { getApartmentArrangements, getDemoApartments, isApartmentArrangement } from '@/lib/content';
import { IMAGES } from '@/lib/demo/images';

export const metadata: Metadata = {
  title: 'Apartments',
  description: 'Explore illustrative apartment profiles with sample interiors, layouts and residential details.'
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
    <Container className="py-6 lg:py-10">
      <section aria-labelledby="apartments-title" className="relative overflow-hidden rounded-sm bg-ink">
        <Media
          image={IMAGES.apartmentDemoSkylineLiving}
          frameClassName="aspect-[4/3] sm:aspect-[16/8] lg:aspect-[16/7]"
          sizes="(min-width: 1280px) 1216px, 100vw"
          priority
        >
          <div className="absolute inset-0 flex items-end bg-gradient-to-t from-black/85 via-black/20 to-transparent p-6 text-white sm:p-10 lg:p-14">
            <div className="max-w-3xl">
              <Kicker tone="light">URJ Apartments · Illustrative collection</Kicker>
              <h1 id="apartments-title" className="mt-3 font-display text-4xl font-semibold leading-tight sm:text-5xl lg:text-6xl">
                A place to feel at home.
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/85 sm:text-base">
                Explore distinct sample residences, from considered interiors to the everyday rhythms of a home.
              </p>
              <ButtonLink href="#residences" variant="inverse" className="mt-6">
                Discover the residences
              </ButtonLink>
            </div>
          </div>
        </Media>
      </section>

      <p className="mt-4 max-w-3xl text-xs leading-relaxed text-ink-subtle">
        Preview collection only. Homes, photographs, locations, layouts, features and arrangement categories are illustrative or unverified. No rates, live availability or working enquiries are provided.
      </p>

      <section id="residences" aria-labelledby="residences-title" className="scroll-mt-24 pt-14 lg:pt-20">
        <div className="flex flex-col gap-6 border-b border-hairline pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <Kicker>Residential collection</Kicker>
            <h2 id="residences-title" className="mt-2 font-display text-3xl font-semibold text-ink sm:text-4xl">
              Find a place to begin
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-muted">
              Browse the illustrative profiles by name, area, layout or feature.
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
          <FilterTabs label="Illustrative arrangement filters" tabs={tabs} />
          <p className="mt-3 text-xs text-ink-subtle">
            Arrangement categories are filter examples only; URJ offerings and terms have not been confirmed.
          </p>
        </div>

        {apartments.length === 0 ? (
          <div className="mt-8 border-y border-hairline py-10 text-center sm:py-14">
            <p className="font-display text-2xl font-semibold text-ink">No sample residences match that search</p>
            <p className="mt-2 text-sm text-ink-muted">Try another term or clear the current filters.</p>
            <ButtonLink href={apartmentsHref()} variant="secondary" className="mt-5">
              Show all examples
            </ButtonLink>
          </div>
        ) : (
          <>
            <p className="mt-6 text-xs text-ink-subtle">
              {apartments.length} sample {apartments.length === 1 ? 'residence' : 'residences'}
            </p>
            <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3 lg:gap-8">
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
