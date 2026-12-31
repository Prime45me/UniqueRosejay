import Link from 'next/link';
import { ArrowLink } from '@/components/ui/Button';
import { Media } from '@/components/ui/Media';
import { Kicker } from '@/components/ui/Typography';
import { apartmentFactLine } from '@/lib/apartments/facts';
import type { ApartmentSummary } from '@/lib/apartments/types';
import { ILLUSTRATIVE_LABEL } from '@/lib/stays/format';

/** Card for a published apartment, matching the Apartments showcase cards. */
export function ApartmentCard({ apartment }: { apartment: ApartmentSummary }) {
  const href = `/apartments/${apartment.slug}`;
  const facts = apartmentFactLine(apartment);
  return (
    <article className="group flex h-full min-w-0 flex-col">
      <Link href={href} aria-label={`Explore ${apartment.name}`} className="block overflow-hidden rounded-sm bg-surface">
        <Media
          image={apartment.image ?? undefined}
          frameClassName="aspect-[4/3]"
          sizes="(min-width: 1024px) 400px, (min-width: 768px) 50vw, 100vw"
          imageClassName="transition-transform duration-500 group-hover:scale-[1.02]"
          placeholderLabel={`Photographs of ${apartment.name} to follow`}
        >
          {apartment.image?.isIllustrative ? (
            <span className="absolute left-3 top-3 rounded-sm bg-canvas/90 px-2 py-1 text-caption font-medium text-ink">{ILLUSTRATIVE_LABEL}</span>
          ) : null}
        </Media>
      </Link>
      <Kicker className="mt-5">{apartment.location}</Kicker>
      <h3 className="mt-2 break-words font-display text-2xl font-semibold text-ink">{apartment.name}</h3>
      {facts ? <p className="mt-1 font-mono text-xs text-accent">{facts}</p> : null}
      <p className="mt-2 break-words text-sm leading-relaxed text-ink-muted">{apartment.summary}</p>
      <ArrowLink href={href} className="mt-auto pt-5">
        View this apartment
      </ArrowLink>
    </article>
  );
}
