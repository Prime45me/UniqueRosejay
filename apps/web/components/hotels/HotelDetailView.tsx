import Link from 'next/link';
import { EnquiryBand } from '@/components/enquiry/EnquiryBand';
import { ShowcaseGallery } from '@/components/stays/ShowcaseGallery';
import { ArrowLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Icon } from '@/components/ui/Icon';
import { Kicker } from '@/components/ui/Typography';
import { ILLUSTRATIVE_LABEL, plural } from '@/lib/hotels/format';
import type { HotelDetail } from '@/lib/hotels/types';

/** Page of one published hotel. A section appears only when URJ has supplied something for it. */
export function HotelDetailView({ hotel }: { hotel: HotelDetail }) {
  const base = `/hotels/${hotel.slug}`;
  const images = hotel.images.map((image) => ({ ...image, caption: image.isIllustrative ? ILLUSTRATIVE_LABEL : undefined }));

  return (
    <>
      <Container className="pt-5 lg:pt-7">
        <nav aria-label="Breadcrumb" className="mb-4 text-xs text-ink-muted">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link href="/hotels" className="hover:text-ink">
                Hotels
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li aria-current="page" className="break-words text-ink">
              {hotel.name}
            </li>
          </ol>
        </nav>
        <ShowcaseGallery images={images} label={hotel.name} />
        {images.some((image) => image.caption) ? (
          <p className="mt-3 text-xs leading-relaxed text-ink-subtle">
            Images marked &ldquo;{ILLUSTRATIVE_LABEL}&rdquo; set the mood and do not show this hotel.
          </p>
        ) : null}
      </Container>

      <Container as="section" className="grid grid-cols-1 gap-8 py-12 lg:grid-cols-12 lg:gap-12 lg:py-16" aria-labelledby="hotel-name">
        <div className="min-w-0 lg:col-span-7">
          <p className="flex items-center gap-1.5 text-kicker font-semibold uppercase text-accent">
            <Icon name="map-pin" className="h-4 w-4 shrink-0" />
            {hotel.location}
          </p>
          <h1 id="hotel-name" className="mt-3 break-words font-display text-4xl font-semibold leading-tight text-ink sm:text-5xl lg:text-6xl">
            {hotel.name}
          </h1>
          <p className="mt-5 font-display text-2xl leading-snug text-ink">{hotel.summary}</p>
        </div>
        <p className="whitespace-pre-line break-words text-sm leading-relaxed text-ink-muted lg:col-span-5 lg:pt-8">{hotel.description}</p>
      </Container>

      {hotel.roomTypes.length ? (
        <section className="border-y border-hairline bg-surface py-14 lg:py-20" aria-labelledby="rooms-title">
          <Container>
            <Kicker>Accommodation</Kicker>
            <h2 id="rooms-title" className="mt-2 font-display text-3xl font-semibold text-ink sm:text-4xl">
              Rooms and suites
            </h2>
            <ul className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
              {hotel.roomTypes.map((room) => (
                <li key={room.id} className="flex min-w-0 flex-col rounded-sm border border-hairline bg-surface-elevated p-6 sm:p-8">
                  <h3 className="break-words font-display text-2xl font-semibold text-ink">{room.name}</h3>
                  {room.maxGuests ? <p className="mt-1 font-mono text-xs text-accent">Up to {plural(room.maxGuests, 'guest')}</p> : null}
                  {room.description ? <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink-muted">{room.description}</p> : null}
                  {room.features.length ? (
                    <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-ink-muted">
                      {room.features.map((feature) => (
                        <li key={feature} className="flex items-center gap-1.5">
                          <Icon name="check" className="h-3.5 w-3.5 shrink-0 text-accent" />
                          {feature}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {hotel.reservationsOpen ? (
                    <ArrowLink href={`${base}/reserve?room=${room.id}`} className="mt-auto pt-6">
                      Request {room.name}
                    </ArrowLink>
                  ) : null}
                </li>
              ))}
            </ul>
          </Container>
        </section>
      ) : null}

      {hotel.facilities.length ? (
        <Container as="section" className="pt-14 lg:pt-20" aria-labelledby="facilities-title">
          <Kicker>At the hotel</Kicker>
          <h2 id="facilities-title" className="mt-2 font-display text-3xl font-semibold text-ink sm:text-4xl">
            Facilities
          </h2>
          <ul className="mt-6 grid grid-cols-1 gap-x-8 border-t border-hairline sm:grid-cols-2 lg:grid-cols-3">
            {hotel.facilities.map((facility) => (
              <li key={facility} className="break-words border-b border-hairline py-3 text-sm text-ink">
                {facility}
              </li>
            ))}
          </ul>
        </Container>
      ) : null}

      <Container className="py-14 lg:py-20">
        {hotel.reservationsOpen ? (
          <>
            <EnquiryBand kicker="Reservations" title="Request a stay" href={`${base}/reserve`} cta="Request a reservation">
              Send your dates and URJ will reply. A request is not a confirmed booking, and no payment is taken on this website.
            </EnquiryBand>
            <p className="mt-4 text-sm text-ink-muted">
              Have a question first?{' '}
              <Link href={`${base}/enquire`} className="font-semibold text-ink underline underline-offset-2 hover:text-accent">
                Send an enquiry
              </Link>
            </p>
          </>
        ) : (
          <EnquiryBand kicker="Hotels" title={`Ask about ${hotel.name}`} href={`${base}/enquire`} cta="Send an enquiry">
            An enquiry does not reserve a room, and bookings are not taken through this website.
          </EnquiryBand>
        )}
      </Container>
    </>
  );
}
