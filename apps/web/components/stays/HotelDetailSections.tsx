import Image from 'next/image';
import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Kicker } from '@/components/ui/Typography';
import type { DemoHotel, SiteImage } from '@/lib/types';

function SectionTitle({ kicker, title, copy }: { kicker: string; title: string; copy: string }) {
  return (
    <div className="max-w-2xl">
      <Kicker>{kicker}</Kicker>
      <h2 className="mt-2 font-display text-3xl font-semibold text-ink sm:text-4xl">{title}</h2>
      <p className="mt-3 text-sm leading-relaxed text-ink-muted">{copy}</p>
    </div>
  );
}

function Photo({ image, label, sizes = '(min-width: 1024px) 560px, 100vw' }: { image?: SiteImage; label: string; sizes?: string }) {
  return image ? (
    <div className="relative aspect-[4/3] overflow-hidden rounded-sm bg-surface">
      <Image
        src={image.src}
        alt={image.alt || label}
        fill
        sizes={sizes}
        className="object-cover"
        style={image.focalPoint ? { objectPosition: image.focalPoint } : undefined}
      />
    </div>
  ) : null;
}

function RoomCard({ room }: { room: DemoHotel['rooms'][number] }) {
  return (
    <article className="overflow-hidden border-b border-hairline pb-6">
      <Photo image={room.images?.[0]} label={room.name} sizes="(min-width: 1024px) 560px, 100vw" />
      <div className="pt-4">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-accent">
          {room.category ?? 'Accommodation'} · sample
        </p>
        <h3 className="mt-1 font-display text-2xl font-semibold text-ink">{room.name}</h3>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">{room.description ?? 'Room description to be confirmed.'}</p>
        {room.amenities.length ? (
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Illustrative room features">
            {room.amenities.slice(0, 3).map((amenity) => (
              <li key={amenity} className="border border-hairline px-3 py-1.5 text-xs text-ink-muted">
                {amenity} · sample
              </li>
            ))}
          </ul>
        ) : null}
        <details className="mt-4 border-t border-hairline pt-3">
          <summary className="cursor-pointer text-xs font-medium text-ink">Room details · sample</summary>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
            <div><dt className="text-ink-subtle">Bed configuration</dt><dd className="mt-1 text-ink">{room.bedConfiguration}</dd></div>
            <div><dt className="text-ink-subtle">Maximum occupancy · sample</dt><dd className="mt-1 text-ink">{room.maxGuests} guests</dd></div>
            <div><dt className="text-ink-subtle">Room size · sample</dt><dd className="mt-1 text-ink">{room.sizeSqm} m²</dd></div>
            {room.view ? <div><dt className="text-ink-subtle">View · sample</dt><dd className="mt-1 text-ink">{room.view}</dd></div> : null}
            <div className="col-span-2"><dt className="text-ink-subtle">Accessibility and included services</dt><dd className="mt-1 text-ink">To be confirmed</dd></div>
          </dl>
        </details>
      </div>
    </article>
  );
}

export function HotelDetailSections({ hotel }: { hotel: DemoHotel }) {
  const hasDining = Boolean(hotel.dining?.length);
  const hasWellness = Boolean(hotel.wellness?.length);
  const hasEvents = Boolean(hotel.eventVenues?.length);
  const hasServices = Boolean(hotel.services?.length);
  const hasOffers = Boolean(hotel.offers?.length);
  const hasDestination = Boolean(hotel.destination?.length);

  return (
    <>
      <section id="location" className="scroll-mt-24 py-14 lg:py-20">
        <Container>
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <SectionTitle
                kicker="The property"
                title="A sense of place"
                copy={hotel.architectureDescription}
              />
              {hotel.highlights.length ? (
                <ul className="mt-5 flex flex-wrap gap-2">
                  {hotel.highlights.slice(0, 3).map((highlight) => (
                    <li key={highlight} className="border border-hairline px-3 py-2 text-xs text-ink-muted">
                      {highlight} · sample
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <div className="border-y border-hairline py-5 lg:col-span-7 lg:py-7">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-accent">Location · sample</p>
              <h3 className="mt-2 font-display text-2xl font-semibold text-ink">{hotel.locationLabel}</h3>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-muted">{hotel.locationDescription}</p>
              <p className="mt-5 border-t border-hairline pt-4 text-xs text-ink-subtle">
                Address, directions and travel times are not verified.
              </p>
            </div>
          </div>
        </Container>
      </section>

      <section id="rooms" className="scroll-mt-24 bg-surface py-14 lg:py-20">
        <Container>
          <SectionTitle
            kicker="Rooms & suites"
            title="Spaces to settle into"
            copy="Explore the sample room styles. Specifications, services, rates and live availability are not verified."
          />
          <div className="mt-8 grid grid-cols-1 gap-7 md:grid-cols-2 lg:gap-10">
            {hotel.rooms.map((room) => <RoomCard key={room.name} room={room} />)}
          </div>
        </Container>
      </section>

      {hasDining ? (
        <section id="dining" className="scroll-mt-24 py-14 lg:py-20">
          <Container>
            <SectionTitle
              kicker="Dining"
              title="A place at the table"
              copy="Illustrative venue concepts. Menus, hours, dietary accommodation and service details need confirmation."
            />
            <div className="mt-8 space-y-8">
              {hotel.dining!.map((venue) => (
                <article key={venue.name} className="grid grid-cols-1 gap-5 border-b border-hairline pb-8 md:grid-cols-12 md:items-center md:gap-8">
                  <div className="md:col-span-5"><Photo image={venue.images[0]} label={venue.name} /></div>
                  <div className="md:col-span-7">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-accent">{venue.kind} · sample</p>
                    <h3 className="mt-1 font-display text-2xl font-semibold text-ink">{venue.name}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-muted">{venue.description}</p>
                    <details className="mt-4 border-t border-hairline pt-3">
                      <summary className="cursor-pointer text-xs font-medium text-ink">Dining details to confirm</summary>
                      <dl className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                        <div><dt className="text-ink-subtle">Cuisine</dt><dd className="mt-1 text-ink">{venue.cuisine}</dd></div>
                        <div><dt className="text-ink-subtle">Style and hours</dt><dd className="mt-1 text-ink">{venue.style} · {venue.hours}</dd></div>
                        <div><dt className="text-ink-subtle">Dietary details</dt><dd className="mt-1 text-ink">{venue.dietaryNotes}</dd></div>
                        <div><dt className="text-ink-subtle">Room service</dt><dd className="mt-1 text-ink">{venue.roomService}</dd></div>
                      </dl>
                    </details>
                  </div>
                </article>
              ))}
            </div>
          </Container>
        </section>
      ) : null}

      {hasWellness ? (
        <section id="wellness" className="scroll-mt-24 bg-surface py-14 lg:py-20">
          <Container>
            <SectionTitle
              kicker="Wellness & leisure"
              title="Time to recharge"
              copy="Sample facilities only. Access, services and operating information are unverified."
            />
            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
              {hotel.wellness!.map((facility) => (
                <article key={facility.name} className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-center">
                  <Photo image={facility.images[0]} label={facility.name} sizes="(min-width: 768px) 300px, 100vw" />
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-accent">{facility.kind} · sample</p>
                    <h3 className="mt-1 font-display text-xl font-semibold text-ink">{facility.name}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-muted">{facility.description}</p>
                    <p className="mt-3 text-xs text-ink-subtle">{facility.access}</p>
                  </div>
                </article>
              ))}
            </div>
          </Container>
        </section>
      ) : null}

      {hasEvents ? (
        <section id="events" className="scroll-mt-24 py-14 lg:py-20">
          <Container>
            <SectionTitle
              kicker="Meetings & celebrations"
              title="Gather together"
              copy="Illustrative event spaces only. Venue capacities, layouts and facilities are not confirmed."
            />
            <div className="mt-8 space-y-8">
              {hotel.eventVenues!.map((venue) => (
                <article key={venue.name} className="grid grid-cols-1 gap-5 border-b border-hairline pb-8 md:grid-cols-12 md:items-center md:gap-8">
                  {venue.images[0] ? <div className="md:col-span-5"><Photo image={venue.images[0]} label={venue.name} /></div> : null}
                  <div className={venue.images[0] ? 'md:col-span-7' : 'md:col-span-12'}>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-accent">{venue.kind}</p>
                    <h3 className="mt-1 font-display text-2xl font-semibold text-ink">{venue.name}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-muted">{venue.description}</p>
                    <details className="mt-4 border-t border-hairline pt-3">
                      <summary className="cursor-pointer text-xs font-medium text-ink">Layouts and capacities · unverified</summary>
                      <ul className="mt-3 flex flex-wrap gap-2 text-xs text-ink-muted">
                        {venue.capacities.map((capacity) => (
                          <li key={capacity.layout} className="border border-hairline px-3 py-2">
                            {capacity.layout}{capacity.guests ? ` · ${capacity.guests} sample guests` : ''}
                          </li>
                        ))}
                      </ul>
                      {venue.areaSqm ? <p className="mt-3 text-xs text-ink-muted">Sample area: {venue.areaSqm} m²</p> : null}
                    </details>
                  </div>
                </article>
              ))}
            </div>
          </Container>
        </section>
      ) : null}

      {hasServices ? (
        <section id="services" className="scroll-mt-24 bg-surface py-14 lg:py-20">
          <Container>
            <SectionTitle
              kicker="Guest services"
              title="Thoughtful details"
              copy="Service availability and arrangements must be confirmed for each property."
            />
            <div className="mt-8 grid grid-cols-1 gap-7 md:grid-cols-2">
              {hotel.services!.map((service) => (
                <article key={service.name} className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-center">
                  {service.images?.[0] ? <Photo image={service.images[0]} label={service.name} sizes="(min-width: 768px) 300px, 100vw" /> : null}
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-accent">Sample service</p>
                    <h3 className="mt-1 font-display text-xl font-semibold text-ink">{service.name}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-muted">{service.description}</p>
                    <p className="mt-3 text-xs text-ink-subtle">{service.availability}</p>
                  </div>
                </article>
              ))}
            </div>
          </Container>
        </section>
      ) : null}

      {hasOffers ? (
        <section id="offers" className="scroll-mt-24 py-14 lg:py-20">
          <Container>
            <SectionTitle
              kicker="Offers & experiences"
              title="Moments to remember"
              copy="Examples of how experiences might be presented. No current offer, price, inclusion or validity period is represented."
            />
            <div className="mt-8 grid grid-cols-1 gap-7 md:grid-cols-2">
              {hotel.offers!.map((offer) => (
                <article key={offer.name} className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-center">
                  <Photo image={offer.images[0]} label={offer.name} sizes="(min-width: 768px) 300px, 100vw" />
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-accent">Sample experience · not bookable</p>
                    <h3 className="mt-1 font-display text-xl font-semibold text-ink">{offer.name}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-muted">{offer.description}</p>
                    <details className="mt-3 text-xs text-ink-muted">
                      <summary className="cursor-pointer font-medium text-ink">Terms to confirm</summary>
                      <p className="mt-2">{offer.eligibility} · {offer.validity} · {offer.conditions}</p>
                    </details>
                  </div>
                </article>
              ))}
            </div>
          </Container>
        </section>
      ) : null}

      {hasDestination ? (
        <section id="destination" className="scroll-mt-24 bg-surface py-14 lg:py-20">
          <Container>
            <SectionTitle
              kicker="Destination"
              title="A wider sense of place"
              copy="Regional references only. These images do not establish the sample hotel's address or proximity to any destination."
            />
            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
              {hotel.destination!.map((experience) => (
                <article key={experience.name}>
                  <Photo image={experience.images[0]} label={experience.name} sizes="(min-width: 1024px) 360px, 100vw" />
                  <p className="mt-3 text-[10px] font-semibold uppercase tracking-wider text-accent">{experience.kind}</p>
                  <h3 className="mt-1 font-display text-xl font-semibold text-ink">{experience.name}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-muted">{experience.description}</p>
                  <p className="mt-3 text-xs text-ink-subtle">{experience.distance}</p>
                </article>
              ))}
            </div>
          </Container>
        </section>
      ) : null}

      <section id="enquire" className="scroll-mt-24 bg-ink py-12 text-canvas sm:py-16">
        <Container>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-12 sm:items-center">
            <div className="sm:col-span-8">
              <Kicker tone="light">Next steps · preview only</Kicker>
              <h2 className="mt-2 font-display text-3xl font-semibold sm:text-4xl">Reservations are not open yet.</h2>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/75">
                This sample property is not bookable. The enquiry preview is disabled and does not send or store information.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 sm:col-span-4 sm:justify-end">
              <ButtonLink href={`/hotels/${hotel.slug}/enquire?type=stay`} variant="inverse" arrow>
                Stay enquiry preview
              </ButtonLink>
              {hasEvents ? (
                <ButtonLink href={`/hotels/${hotel.slug}/enquire?type=event`} variant="secondary">
                  Event enquiry preview
                </ButtonLink>
              ) : null}
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
