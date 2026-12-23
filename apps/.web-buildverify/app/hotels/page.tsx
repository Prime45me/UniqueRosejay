import type { Metadata } from 'next';
import { HotelCard } from '@/components/stays/HotelCard';
import { Container } from '@/components/ui/Container';
import { Media } from '@/components/ui/Media';
import { Kicker } from '@/components/ui/Typography';
import { getDemoHotels } from '@/lib/content';
import { IMAGES } from '@/lib/demo/images';

export const metadata: Metadata = {
  title: 'Hotels',
  description: 'Explore illustrative hotel profiles with rooms, dining, wellness and guest experiences.'
};

export default async function HotelsPage() {
  const hotels = await getDemoHotels();

  return (
    <Container className="py-6 lg:py-10">
      <section aria-labelledby="hotels-title" className="relative overflow-hidden rounded-sm bg-ink">
        <Media
          image={IMAGES.hotelExteriorPalm}
          frameClassName="aspect-[4/3] sm:aspect-[16/8] lg:aspect-[16/7]"
          sizes="(min-width: 1280px) 1216px, 100vw"
          priority
          imageClassName="opacity-90"
        >
          <div className="absolute inset-0 flex items-end bg-gradient-to-t from-black/85 via-black/25 to-transparent p-6 text-canvas sm:p-10 lg:p-14">
            <div className="max-w-3xl">
              <Kicker tone="light">URJ Hotels · Demonstration collection</Kicker>
              <h1 id="hotels-title" className="mt-3 font-display text-4xl font-semibold leading-tight sm:text-5xl lg:text-6xl">
                Every stay has a story.
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/85 sm:text-base">
                Discover sample hotel profiles shaped around a sense of place, thoughtful spaces and the moments in between.
              </p>
              <a
                href="#properties"
                className="mt-6 inline-flex min-h-11 items-center border-b border-white/70 text-xs font-semibold tracking-wide text-white transition-colors hover:border-white"
              >
                Explore the collection <span className="ml-2" aria-hidden>↓</span>
              </a>
            </div>
          </div>
        </Media>
      </section>

      <p className="mt-4 max-w-3xl text-xs leading-relaxed text-ink-subtle">
        Preview collection only. Properties, photographs, facilities, locations and guest experiences are illustrative; rates, availability and reservations are not provided.
      </p>

      <section id="properties" aria-labelledby="hotel-listings" className="scroll-mt-24 pt-14 lg:pt-20">
        <div className="mb-8 max-w-2xl">
          <Kicker>Places to stay</Kicker>
          <h2 id="hotel-listings" className="mt-2 font-display text-3xl font-semibold text-ink sm:text-4xl">
            Discover each property
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted">
            Explore the character, rooms and optional experiences in each illustrative profile.
          </p>
        </div>
        <div className="space-y-10 lg:space-y-14">
          {hotels.map((hotel, index) => (
            <HotelCard key={hotel.slug} hotel={hotel} priority={index === 0} />
          ))}
        </div>
      </section>
    </Container>
  );
}
