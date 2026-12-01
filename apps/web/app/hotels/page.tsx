import type { Metadata } from 'next';
import { HotelCard } from '@/components/stays/HotelCard';
import { Container } from '@/components/ui/Container';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Media } from '@/components/ui/Media';
import { NoticePanel } from '@/components/ui/Notice';
import { Kicker, SectionHeader } from '@/components/ui/Typography';
import { getDemoHotels } from '@/lib/content';
import { IMAGES } from '@/lib/demo/images';

export const metadata: Metadata = {
  title: 'Hotels',
  description: 'Explore sample hotel profiles with rooms, dining, wellness, events, services and destination guides.'
};

const HOW_IT_WILL_WORK: { icon: IconName; title: string; copy: string }[] = [
  { icon: 'bed', title: 'Explore each property', copy: 'Open a profile for its sample story, rooms and optional hospitality sections.' },
  { icon: 'clock', title: 'Review the details', copy: 'Rates, availability, facilities and location information are not verified.' },
  { icon: 'check', title: 'Enquiries are a preview', copy: 'Forms are disabled and do not send or store information.' }
];

export default async function HotelsPage() {
  const hotels = await getDemoHotels();

  return (
    <Container className="py-10 lg:py-14">
      <div className="relative overflow-hidden rounded-sm border border-hairline bg-ink">
        <Media
          image={IMAGES.hotelExteriorPalm}
          frameClassName="min-h-[300px] sm:min-h-[380px] lg:min-h-[440px]"
          sizes="(min-width: 1280px) 1216px, 100vw"
          priority
          imageClassName="opacity-90"
        >
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent p-6 pt-24 text-canvas sm:p-10 sm:pt-28">
            <Kicker tone="light">URJ Hotels · Demonstration</Kicker>
            <h1 className="mt-2 max-w-3xl text-4xl font-semibold sm:text-5xl">A distinct story for every stay</h1>
            <p className="mt-3 max-w-xl text-sm text-white/85">
              Explore property-specific pages for rooms, dining, wellness, events, guest services and destination inspiration.
            </p>
          </div>
        </Media>
      </div>

      <NoticePanel title="Availability and reservations are not yet open" className="mt-8">
        Listings, property details and photographs are illustrative only. This preview does not check availability, publish rates, or accept reservations.
      </NoticePanel>

      <section aria-labelledby="hotel-listings" className="mt-12">
        <SectionHeader kicker="Listings" title={<span id="hotel-listings">Featured Hotels</span>} />
        <div className="mt-8 space-y-8">
          {hotels.map((hotel, index) => (
            <HotelCard key={hotel.slug} hotel={hotel} priority={index === 0} />
          ))}
        </div>
      </section>

      <section aria-labelledby="hotel-process" className="mt-16 rounded-sm border border-hairline bg-surface p-6 sm:p-10">
        <Kicker>About this preview</Kicker>
        <h2 id="hotel-process" className="mt-2 text-3xl font-semibold text-ink">
          What these hotel profiles demonstrate
        </h2>
        <ol className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-3">
          {HOW_IT_WILL_WORK.map((step, index) => (
            <li key={step.title}>
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs text-accent">0{index + 1}</span>
                <Icon name={step.icon} className="h-4 w-4 text-ink-muted" />
              </div>
              <h3 className="mt-3 text-base font-semibold text-ink">{step.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{step.copy}</p>
            </li>
          ))}
        </ol>
      </section>
    </Container>
  );
}
