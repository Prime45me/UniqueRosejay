import type { Metadata } from 'next';
import { HotelRow } from '@/components/hotels/HotelRow';
import { EnquiryBand } from '@/components/enquiry/EnquiryBand';
import { REPRESENTATIVE_NOTE, RepresentativeNote, ShowcaseRow } from '@/components/stays/ShowcaseCard';
import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Media } from '@/components/ui/Media';
import { Kicker } from '@/components/ui/Typography';
import { getHotels } from '@/lib/content';
import { IMAGES } from '@/lib/demo/images';
import { getPublishedHotels } from '@/lib/hotels/api';
import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Hotels & Hospitality',
  description: 'URJ Hotels: considered hospitality, from calm rooms to shared tables. Explore the approach and send an enquiry.',
  path: '/hotels'
});

export default async function HotelsPage() {
  // The showcase describes a style of stay. It gives way to real hotels as soon as one is published.
  const { hotels, reservationsOpen } = await getPublishedHotels();
  const showcases = hotels.length ? [] : await getHotels();

  return (
    <Container className="py-6 lg:py-10">
      <section aria-labelledby="hotels-title" className="overflow-hidden rounded-sm bg-ink">
        <Media
          image={IMAGES.hotelExteriorEvening}
          frameClassName="aspect-[3/4] sm:aspect-[16/9] lg:aspect-[16/7]"
          sizes="(min-width: 1280px) 1216px, 100vw"
          priority
          viewer={{ note: hotels.length ? 'This photograph is representative and does not show a URJ hotel.' : REPRESENTATIVE_NOTE }}
        >
          <div className="absolute inset-0 flex items-end bg-gradient-to-t from-black/85 via-black/25 to-transparent p-6 text-canvas sm:p-10 lg:p-14">
            <div className="max-w-3xl">
              <Kicker tone="light">URJ Hotels</Kicker>
              <h1 id="hotels-title" className="mt-3 font-display text-4xl font-semibold leading-tight sm:text-5xl lg:text-6xl">
                Every stay has a story.
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/85 sm:text-base">
                Hospitality shaped by a sense of place, thoughtful rooms and the moments in between.
              </p>
              <ButtonLink href="#settings" variant="inverse" className="relative z-20 mt-6">
                Explore Hotels
              </ButtonLink>
            </div>
          </div>
        </Media>
      </section>
      <div className="mt-3">
        {hotels.length ? (
          <p className="text-xs leading-relaxed text-ink-subtle">The photograph above is representative and does not show a URJ hotel.</p>
        ) : (
          <RepresentativeNote />
        )}
      </div>

      <section id="settings" aria-labelledby="hotel-settings" className="scroll-mt-24 py-14 lg:py-20">
        <div className="mb-10 max-w-2xl">
          <Kicker>{hotels.length ? 'Our hotels' : 'Two settings'}</Kicker>
          <h2 id="hotel-settings" className="mt-2 font-display text-3xl font-semibold text-ink sm:text-4xl">
            {hotels.length ? 'Choose where to stay' : 'A stay for the mood you are in'}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted">
            {hotels.length
              ? 'Open a hotel to see where it is, how it looks and the accommodation it offers.'
              : 'One slows the day down. The other is ready for it. Together they describe the hospitality URJ stands for.'}
          </p>
        </div>
        <div className="space-y-14 lg:space-y-20">
          {hotels.map((hotel, index) => (
            <HotelRow key={hotel.slug} hotel={hotel} reverse={index % 2 === 1} />
          ))}
          {showcases.map((showcase, index) => (
            <ShowcaseRow key={showcase.slug} showcase={showcase} href={`/hotels/${showcase.slug}`} reverse={index % 2 === 1} />
          ))}
        </div>
      </section>

      <EnquiryBand kicker="Hotels" title="Speak to us about Hotels" href="/contact?area=hotels" cta="Send an enquiry">
        Tell us what you would like to know, whether it is about a stay, an event or working with URJ.{' '}
        {hotels.length && reservationsOpen
          ? 'To ask for a stay, open a hotel and send a reservation request.'
          : 'Bookings are not taken through this website.'}
      </EnquiryBand>
    </Container>
  );
}
