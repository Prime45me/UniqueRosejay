import Image from 'next/image';
import Link from 'next/link';
import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Icon } from '@/components/ui/Icon';
import { Ledger, NoticePanel } from '@/components/ui/Notice';
import { DemoLabel } from '@/components/ui/Notice';
import { Kicker } from '@/components/ui/Typography';
import type { DemoHotel, SiteImage } from '@/lib/types';

function SectionTitle({ kicker, title, copy }: { kicker: string; title: string; copy: string }) {
  return (
    <div className="max-w-2xl">
      <Kicker>{kicker}</Kicker>
      <h2 className="mt-2 text-3xl font-semibold text-ink sm:text-4xl">{title}</h2>
      <p className="mt-3 text-sm leading-relaxed text-ink-muted">{copy}</p>
    </div>
  );
}

function PhotoStrip({ images, label }: { images: SiteImage[]; label: string }) {
  if (images.length === 0) return null;

  return (
    <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
      {images.slice(0, 3).map((image) => (
        <li key={image.src} className="relative aspect-[4/3] overflow-hidden rounded-sm border border-hairline bg-surface">
          <Image
            src={image.src}
            alt={image.alt || label}
            fill
            sizes="(min-width: 768px) 300px, 50vw"
            className="object-cover"
            style={image.focalPoint ? { objectPosition: image.focalPoint } : undefined}
          />
        </li>
      ))}
    </ul>
  );
}

function RoomCard({ hotel, room }: { hotel: DemoHotel; room: DemoHotel['rooms'][number] }) {
  return (
    <article className="overflow-hidden rounded-sm border border-hairline bg-surface-elevated">
      {room.images?.[0] ? (
        <div className="relative aspect-[4/3] border-b border-hairline bg-surface">
          <Image src={room.images[0].src} alt={room.images[0].alt} fill sizes="(min-width: 1024px) 380px, 100vw" className="object-cover" />
        </div>
      ) : null}
      <div className="p-5 sm:p-6">
        <p className="text-caption font-semibold uppercase tracking-wider text-accent">{room.category ?? 'Accommodation'}</p>
        <h3 className="mt-1.5 font-display text-2xl font-semibold text-ink">{room.name}</h3>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">{room.description ?? 'Room description to be confirmed.'}</p>
        <dl className="mt-4 grid grid-cols-2 gap-3 border-y border-hairline py-4 text-xs">
          <div>
            <dt className="text-ink-subtle">Bed configuration</dt>
            <dd className="mt-1 font-medium text-ink">{room.bedConfiguration}</dd>
          </div>
          <div>
            <dt className="text-ink-subtle">Maximum occupancy</dt>
            <dd className="mt-1 font-mono tabular-nums text-ink">{room.maxGuests} guests · sample</dd>
          </div>
          <div>
            <dt className="text-ink-subtle">Room size</dt>
            <dd className="mt-1 font-mono tabular-nums text-ink">{room.sizeSqm} m² · sample</dd>
          </div>
          <div>
            <dt className="text-ink-subtle">View</dt>
            <dd className="mt-1 text-ink">{room.view ?? 'To be confirmed'}</dd>
          </div>
        </dl>
        <div className="mt-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink">In-room amenities · sample</p>
          <ul className="mt-2 space-y-1.5 text-xs text-ink-muted">
            {room.amenities.map((amenity) => (
              <li key={amenity} className="flex items-start gap-2">
                <Icon name="check" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                <span>{amenity}</span>
              </li>
            ))}
          </ul>
        </div>
        {room.includedServices?.length ? (
          <p className="mt-4 text-xs leading-relaxed text-ink-muted">
            <span className="font-semibold text-ink">Included services:</span> {room.includedServices.join(' · ')}
          </p>
        ) : null}
        <p className="mt-4 text-xs leading-relaxed text-ink-muted">
          <span className="font-semibold text-ink">Accessibility:</span>{' '}
          {room.accessibilityFeatures?.length ? room.accessibilityFeatures.join(' · ') : 'Details to be confirmed'}
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
          <span className="text-xs text-ink-muted">Rates and availability to be confirmed</span>
          <Link href={`/hotels/${hotel.slug}/enquire?type=stay`} className="text-xs font-semibold text-accent hover:text-accent-hover">
            Enquire about this room <span aria-hidden>→</span>
          </Link>
        </div>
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
      <section id="overview" className="scroll-mt-24 border-t border-hairline py-14 lg:py-18">
        <Container>
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <SectionTitle
                kicker="The property"
                title="A stay with its own character"
                copy={hotel.propertyCharacter}
              />
              <div className="mt-6">
                <Kicker>Architecture &amp; interiors</Kicker>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">{hotel.architectureDescription}</p>
              </div>
            </div>
            <div className="lg:col-span-7">
              <div className="rounded-sm border border-hairline bg-surface-elevated p-6 sm:p-8">
                <Kicker>Location &amp; surroundings</Kicker>
                <p className="mt-2 font-display text-2xl font-semibold text-ink">{hotel.locationLabel}</p>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">{hotel.locationDescription}</p>
                <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-hairline pt-5 text-xs">
                  <div>
                    <dt className="text-ink-subtle">Check-in · sample</dt>
                    <dd className="mt-1 font-mono text-ink">{hotel.checkInTime}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-subtle">Check-out · sample</dt>
                    <dd className="mt-1 font-mono text-ink">{hotel.checkOutTime}</dd>
                  </div>
                </dl>
                <p className="mt-4 text-xs text-ink-muted">Rates, directions and travel times are not verified.</p>
              </div>
            </div>
          </div>
        </Container>
      </section>

      <section id="rooms" className="scroll-mt-24 bg-surface py-14 lg:py-18">
        <Container>
          <SectionTitle
            kicker="Rooms & suites"
            title="Find the right space"
            copy="Compare the sample room descriptions, layouts, occupancy and amenities. Rates and live availability are not provided."
          />
          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
            {hotel.rooms.map((room) => <RoomCard key={room.name} hotel={hotel} room={room} />)}
          </div>
        </Container>
      </section>

      {hasDining ? (
        <section id="dining" className="scroll-mt-24 border-t border-hairline py-14 lg:py-18">
          <Container>
            <SectionTitle
              kicker="Restaurants & dining"
              title="A place at the table"
              copy="Dining venues are configured per property. Menus, hours, dietary accommodation and room-service details require confirmation."
            />
            <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
              {hotel.dining!.map((venue) => (
                <article key={venue.name} className="overflow-hidden rounded-sm border border-hairline bg-surface-elevated">
                  {venue.images.length ? <PhotoStrip images={venue.images} label={venue.name} /> : null}
                  <div className="p-5 sm:p-6">
                    <DemoLabel>Sample venue · not verified</DemoLabel>
                    <p className="mt-3 text-caption font-semibold uppercase tracking-wider text-accent">{venue.kind}</p>
                    <h3 className="mt-1 font-display text-2xl font-semibold text-ink">{venue.name}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-muted">{venue.description}</p>
                    <dl className="mt-4 divide-y divide-hairline border-y border-hairline text-xs">
                      <div className="flex justify-between gap-4 py-2.5"><dt className="text-ink-muted">Cuisine</dt><dd className="text-right text-ink">{venue.cuisine}</dd></div>
                      <div className="flex justify-between gap-4 py-2.5"><dt className="text-ink-muted">Style</dt><dd className="text-right text-ink">{venue.style}</dd></div>
                      <div className="flex justify-between gap-4 py-2.5"><dt className="text-ink-muted">Hours</dt><dd className="text-right text-ink">{venue.hours}</dd></div>
                    </dl>
                    <p className="mt-3 text-xs leading-relaxed text-ink-muted">{venue.dietaryNotes}</p>
                    <p className="mt-1 text-xs leading-relaxed text-ink-muted">{venue.roomService}</p>
                    <Link href={`/hotels/${hotel.slug}/enquire?type=dining`} className="mt-4 inline-flex text-xs font-semibold text-accent hover:text-accent-hover">
                      Ask about dining <span className="ml-1" aria-hidden>→</span>
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </Container>
        </section>
      ) : null}

      {hasWellness ? (
        <section id="wellness" className="scroll-mt-24 bg-surface py-14 lg:py-18">
          <Container>
            <SectionTitle
              kicker="Wellness & leisure"
              title="Make room to recharge"
              copy="Only facilities configured for this property appear here. Facility access, services and operating hours remain unverified."
            />
            <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2">
              {hotel.wellness!.map((facility) => (
                <article key={facility.name} className="rounded-sm border border-hairline bg-surface-elevated p-5 sm:p-6">
                  {facility.images.length ? <PhotoStrip images={facility.images} label={facility.name} /> : null}
                  <DemoLabel>Sample facility · not verified</DemoLabel>
                  <p className="mt-3 text-caption font-semibold uppercase tracking-wider text-accent">{facility.kind}</p>
                  <h3 className="mt-1 font-display text-2xl font-semibold text-ink">{facility.name}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-muted">{facility.description}</p>
                  <p className="mt-4 border-t border-hairline pt-3 text-xs text-ink-muted">{facility.access}</p>
                </article>
              ))}
            </div>
          </Container>
        </section>
      ) : null}

      {hasEvents ? (
        <section id="events" className="scroll-mt-24 border-t border-hairline py-14 lg:py-18">
          <Container>
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-8">
                <SectionTitle
                  kicker="Meetings, conferences & events"
                  title="Bring people together"
                  copy="Explore sample venue formats for meetings and celebrations. Capacities and facility claims are intentionally left unconfirmed."
                />
              </div>
              <div className="lg:col-span-4 lg:text-right">
                <ButtonLink href={`/hotels/${hotel.slug}/enquire?type=event`} variant="secondary" arrow>
                  Enquire about an event
                </ButtonLink>
              </div>
            </div>
            <div className="mt-8 space-y-5">
              {hotel.eventVenues!.map((venue) => (
                <article key={venue.name} className="grid grid-cols-1 overflow-hidden rounded-sm border border-hairline bg-surface-elevated lg:grid-cols-12">
                  {venue.images.length ? (
                    <div className="lg:col-span-5">
                      <PhotoStrip images={venue.images} label={venue.name} />
                    </div>
                  ) : null}
                  <div className={`p-5 sm:p-7 ${venue.images.length ? 'lg:col-span-7' : 'lg:col-span-12'}`}>
                    <DemoLabel>Sample venue · capacities not verified</DemoLabel>
                    <p className="mt-3 text-caption font-semibold uppercase tracking-wider text-accent">{venue.kind}</p>
                    <h3 className="mt-1 font-display text-2xl font-semibold text-ink">{venue.name}</h3>
                    <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ink-muted">{venue.description}</p>
                    <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2">
                      <div>
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-ink">Room layouts</h4>
                        <ul className="mt-2 flex flex-wrap gap-2">
                          {venue.capacities.map((capacity) => (
                            <li key={capacity.layout} className="rounded-sm border border-hairline bg-canvas px-2.5 py-1.5 text-xs text-ink">
                              {capacity.layout} · {capacity.guests ? `${capacity.guests} sample guests` : 'capacity to be confirmed'}
                            </li>
                          ))}
                        </ul>
                        {venue.areaSqm ? <p className="mt-2 text-xs text-ink-muted">Sample area: {venue.areaSqm} m²</p> : null}
                      </div>
                      <ul className="space-y-2 text-xs text-ink-muted">
                        {venue.features.map((feature) => <li key={feature} className="flex gap-2"><Icon name="check" className="h-3.5 w-3.5 shrink-0 text-accent" />{feature}</li>)}
                      </ul>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </Container>
        </section>
      ) : null}

      {hasServices ? (
        <section id="services" className="scroll-mt-24 bg-surface py-14 lg:py-18">
          <Container>
            <SectionTitle
              kicker="Guest services"
              title="Help for the details"
              copy="Each service is optional and appears only when enabled for the property. Availability and policies must be confirmed."
            />
            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {hotel.services!.map((service) => (
                <article key={service.name} className="overflow-hidden rounded-sm border border-hairline bg-surface-elevated p-5">
                  {service.images?.length ? <PhotoStrip images={service.images} label={service.name} /> : null}
                  <DemoLabel>Sample service · not verified</DemoLabel>
                  <h3 className="mt-3 font-display text-xl font-semibold text-ink">{service.name}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-muted">{service.description}</p>
                  <p className="mt-3 border-t border-hairline pt-3 text-xs text-ink-muted">{service.availability}</p>
                </article>
              ))}
            </div>
          </Container>
        </section>
      ) : null}

      {hasOffers ? (
        <section id="offers" className="scroll-mt-24 border-t border-hairline py-14 lg:py-18">
          <Container>
            <SectionTitle
              kicker="Offers & packages"
              title="Experiences, thoughtfully composed"
              copy="This section demonstrates the fields an offer can carry. No discount, price, inclusion or validity period is represented as current."
            />
            <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
              {hotel.offers!.map((offer) => (
                <article key={offer.name} className="rounded-sm border border-hairline bg-surface-elevated p-5 sm:p-6">
                  {offer.images.length ? <PhotoStrip images={offer.images} label={offer.name} /> : null}
                  <DemoLabel>Sample offer format · not available to book</DemoLabel>
                  <h3 className="mt-3 font-display text-2xl font-semibold text-ink">{offer.name}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-muted">{offer.description}</p>
                  <Ledger
                    className="mt-4"
                    rows={[
                      { label: 'Inclusions', value: offer.inclusions.join(' · ') },
                      { label: 'Eligibility', value: offer.eligibility },
                      { label: 'Validity', value: offer.validity },
                      { label: 'Conditions', value: offer.conditions }
                    ]}
                  />
                </article>
              ))}
            </div>
          </Container>
        </section>
      ) : null}

      {hasDestination ? (
        <section id="destination" className="scroll-mt-24 bg-surface py-14 lg:py-18">
          <Container>
            <SectionTitle
              kicker="Destination & local experiences"
              title="Get to know the surroundings"
              copy="Local guides should be built from verified locations and practical information. No partnership or hotel-arranged activity is implied."
            />
            <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
              {hotel.destination!.map((experience) => (
                <article key={experience.name} className="overflow-hidden rounded-sm border border-hairline bg-surface-elevated">
                  {experience.images.length ? <PhotoStrip images={experience.images} label={experience.name} /> : null}
                  <div className="p-5 sm:p-6">
                    <DemoLabel>Sample guide entry · location not verified</DemoLabel>
                    <p className="mt-3 text-caption font-semibold uppercase tracking-wider text-accent">{experience.kind}</p>
                    <h3 className="mt-1 font-display text-2xl font-semibold text-ink">{experience.name}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-muted">{experience.description}</p>
                    <p className="mt-4 border-t border-hairline pt-3 text-xs text-ink-muted">{experience.distance}</p>
                  </div>
                </article>
              ))}
            </div>
          </Container>
        </section>
      ) : null}

      <section id="enquire" className="scroll-mt-24 py-14 lg:py-18">
        <Container>
          <NoticePanel title="Reservation and event enquiries are a preview">
            These sample properties are not bookable. No request is sent, and availability, rates, services and venue details have not been verified.
          </NoticePanel>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <ButtonLink href={`/hotels/${hotel.slug}/enquire?type=stay`} arrow>Enquire about a stay</ButtonLink>
            {hasEvents ? (
              <ButtonLink href={`/hotels/${hotel.slug}/enquire?type=event`} variant="secondary">Enquire about an event</ButtonLink>
            ) : null}
          </div>
        </Container>
      </section>
    </>
  );
}
