import Link from 'next/link';
import { ArrowLink } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Media } from '@/components/ui/Media';
import { DemoLabel } from '@/components/ui/Notice';
import type { DemoApartment } from '@/lib/types';

export function SpatialMetrics({ apartment }: { apartment: DemoApartment }) {
  const cells = [
    { value: `${apartment.bedrooms} / ${apartment.bathrooms}`, label: 'Bed / bath · sample', mono: true },
    { value: `${apartment.areaSqm} m²`, label: 'Floor area · sample', mono: true },
    { value: apartment.utilitiesIncluded ? 'Included · sample' : 'Separate · sample', label: 'Utilities', mono: false }
  ];

  return (
    <dl className="grid grid-cols-3 divide-x divide-hairline rounded-sm border border-hairline bg-canvas text-center">
      {cells.map((cell) => (
        <div key={cell.label} className="flex flex-col-reverse px-2 py-2.5">
          <dt className="text-caption text-ink-subtle">{cell.label}</dt>
          <dd className={`text-xs font-medium text-ink ${cell.mono ? 'font-mono tabular-nums' : ''}`}>{cell.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ApartmentCard({ apartment, arrangementLabel }: { apartment: DemoApartment; arrangementLabel: string }) {
  const amenities = apartment.amenities ?? [];

  return (
    <article className="flex flex-col overflow-hidden rounded-sm border border-hairline bg-surface-elevated transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <Link href={`/apartments/${apartment.slug}`} aria-label={`View ${apartment.name} sample details`}>
        <Media
          image={apartment.images[0]}
          frameClassName="aspect-landscape border-b border-hairline"
          sizes="(min-width: 1024px) 400px, (min-width: 768px) 50vw, 100vw"
        />
      </Link>

      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <DemoLabel>Sample residence · not verified</DemoLabel>
        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption uppercase tracking-wider text-ink-subtle">
          <span className="font-semibold text-accent">{arrangementLabel} · sample</span>
          <span aria-hidden="true">·</span>
          <span>{apartment.furnishing} · sample</span>
        </div>
        <h2 className="mt-2 text-2xl font-semibold text-ink">
          <Link href={`/apartments/${apartment.slug}`} className="transition-colors hover:text-accent">
            {apartment.name}
          </Link>
        </h2>
        <p className="mt-1 inline-flex items-center gap-1 text-xs text-ink-subtle">
          <Icon name="map-pin" className="h-3.5 w-3.5" />
          {apartment.locationLabel} · sample location
        </p>
        <p className="mt-3 text-xs leading-relaxed text-ink-muted">{apartment.summary}</p>

        <div className="mt-4">
          <SpatialMetrics apartment={apartment} />
        </div>

        {amenities.length ? (
          <div className="mt-4">
            <p className="text-caption font-semibold uppercase tracking-wider text-ink-subtle">Feature examples · unverified</p>
            <ul className="mt-2 space-y-1.5 text-xs text-ink-muted">
              {amenities.slice(0, 3).map((amenity) => (
                <li key={amenity} className="flex items-start gap-2">
                  <Icon name="check" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                  <span>{amenity}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <ArrowLink href={`/apartments/${apartment.slug}`} className="mt-5 border-t border-hairline pt-4">
          Explore sample residence
        </ArrowLink>
      </div>
    </article>
  );
}
