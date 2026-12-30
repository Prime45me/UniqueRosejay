import Link from 'next/link';
import { ArrowLink } from '@/components/ui/Button';
import { Media } from '@/components/ui/Media';
import { Kicker } from '@/components/ui/Typography';
import { ILLUSTRATIVE_LABEL } from '@/lib/hotels/format';
import type { HotelSummary } from '@/lib/hotels/types';

/** Wide editorial row for a published hotel, matching the Hotels showcase rows. */
export function HotelRow({ hotel, reverse }: { hotel: HotelSummary; reverse: boolean }) {
  const href = `/hotels/${hotel.slug}`;
  return (
    <article className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-12">
      <Link
        href={href}
        aria-label={`Explore ${hotel.name}`}
        className={`group block overflow-hidden rounded-sm bg-surface lg:col-span-7 ${reverse ? 'lg:order-2' : ''}`}
      >
        <Media
          image={hotel.image ?? undefined}
          frameClassName="aspect-[4/3] sm:aspect-[16/10]"
          sizes="(min-width: 1024px) 700px, 100vw"
          imageClassName="transition-transform duration-500 group-hover:scale-[1.02]"
          placeholderLabel={`Photographs of ${hotel.name} to follow`}
        >
          {hotel.image?.isIllustrative ? (
            <span className="absolute left-3 top-3 rounded-sm bg-canvas/90 px-2 py-1 text-caption font-medium text-ink">{ILLUSTRATIVE_LABEL}</span>
          ) : null}
        </Media>
      </Link>
      <div className="min-w-0 lg:col-span-5">
        <Kicker>{hotel.location}</Kicker>
        <h3 className="mt-2 break-words font-display text-3xl font-semibold leading-tight text-ink sm:text-4xl">{hotel.name}</h3>
        <p className="mt-4 text-sm leading-relaxed text-ink-muted">{hotel.summary}</p>
        <ArrowLink href={href} className="mt-6">
          Explore this hotel
        </ArrowLink>
      </div>
    </article>
  );
}
