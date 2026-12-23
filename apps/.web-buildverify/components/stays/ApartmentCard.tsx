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
    <dl className="grid grid-cols-3 divide-x divide-hairline border-y border-hairline py-3 text-center">
      {cells.map((cell) => (
        <div key={cell.label} className="flex flex-col-reverse px-2">
          <dt className="mt-1 text-[10px] leading-tight text-ink-subtle">{cell.label}</dt>
          <dd className={`text-xs font-medium text-ink ${cell.mono ? 'font-mono tabular-nums' : ''}`}>{cell.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ApartmentCard({ apartment, arrangementLabel }: { apartment: DemoApartment; arrangementLabel: string }) {
  return (
    <article className="group flex flex-col">
      <Link
        href={`/apartments/${apartment.slug}`}
        aria-label={`Explore ${apartment.name}, an illustrative residence`}
        className="block overflow-hidden rounded-sm bg-surface"
      >
        <Media
          image={apartment.images[0]}
          frameClassName="aspect-[4/3]"
          sizes="(min-width: 1024px) 400px, (min-width: 768px) 50vw, 100vw"
          imageClassName="transition-transform duration-500 group-hover:scale-[1.02]"
        />
      </Link>

      <div className="flex flex-1 flex-col pt-5">
        <DemoLabel>Illustrative residence</DemoLabel>
        <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-accent">
          {arrangementLabel} · sample
        </p>
        <h3 className="mt-2 font-display text-2xl font-semibold text-ink">
          <Link href={`/apartments/${apartment.slug}`} className="transition-colors hover:text-accent">
            {apartment.name}
          </Link>
        </h3>
        <p className="mt-2 inline-flex items-center gap-1 text-xs text-ink-subtle">
          <Icon name="map-pin" className="h-3.5 w-3.5" />
          {apartment.locationLabel} · sample location
        </p>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted">{apartment.summary}</p>
        <p className="mt-4 text-[10px] uppercase tracking-wider text-ink-subtle">
          {apartment.furnishing} · sample
        </p>
        <ArrowLink href={`/apartments/${apartment.slug}`} className="mt-auto border-b border-hairline py-4">
          Explore the residence
        </ArrowLink>
      </div>
    </article>
  );
}
