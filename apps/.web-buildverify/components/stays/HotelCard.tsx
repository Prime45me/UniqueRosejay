import Link from 'next/link';
import { ArrowLink } from '@/components/ui/Button';
import { Media } from '@/components/ui/Media';
import { DemoLabel } from '@/components/ui/Notice';
import { Kicker } from '@/components/ui/Typography';
import type { DemoHotel } from '@/lib/types';

/** Editorial property preview. Detailed sample specifications live on the property profile. */
export function HotelCard({ hotel, priority = false }: { hotel: DemoHotel; priority?: boolean }) {
  return (
    <article className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-10">
      <Link href={`/hotels/${hotel.slug}`} className="group block overflow-hidden rounded-sm bg-surface lg:col-span-7" aria-label={`Explore ${hotel.name}`}>
        <Media
          image={hotel.images[0]}
          frameClassName="aspect-[4/3] sm:aspect-[16/10]"
          sizes="(min-width: 1024px) 700px, 100vw"
          priority={priority}
          imageClassName="transition-transform duration-500 group-hover:scale-[1.02]"
        />
      </Link>

      <div className="lg:col-span-5 lg:py-6">
        <DemoLabel>Sample property · not verified</DemoLabel>
        <Kicker className="mt-4">A distinctive stay · sample</Kicker>
        <h3 className="mt-2 font-display text-3xl font-semibold leading-tight text-ink sm:text-4xl">
          {hotel.name}
        </h3>
        <p className="mt-3 text-xs text-accent">{hotel.locationLabel} · sample location</p>
        <p className="mt-4 text-sm leading-relaxed text-ink-muted">{hotel.summary}</p>

        {hotel.highlights.length ? (
          <ul className="mt-5 flex flex-wrap gap-2" aria-label="Illustrative property highlights">
            {hotel.highlights.slice(0, 3).map((highlight) => (
              <li key={highlight} className="border border-hairline bg-surface px-3 py-2 text-xs text-ink-muted">
                {highlight} · sample
              </li>
            ))}
          </ul>
        ) : null}

        <ArrowLink href={`/hotels/${hotel.slug}`} className="mt-6 border-t border-hairline pt-4">
          Explore the sample profile
        </ArrowLink>
      </div>
    </article>
  );
}
