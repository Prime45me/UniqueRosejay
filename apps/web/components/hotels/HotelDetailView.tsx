import { ListingDetailView } from '@/components/stays/ListingDetailView';
import { ArrowLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Icon } from '@/components/ui/Icon';
import { Kicker } from '@/components/ui/Typography';
import type { HotelDetail } from '@/lib/hotels/types';
import { plural } from '@/lib/stays/format';

/** Page of one published hotel: the shared listing page plus its accommodation categories. */
export function HotelDetailView({ hotel }: { hotel: HotelDetail }) {
  return (
    <ListingDetailView
      division="hotel"
      listing={hotel}
      facilitiesKicker="At the hotel"
      closedText="An enquiry does not reserve a room, and bookings are not taken through this website."
    >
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
                    <ArrowLink href={`/hotels/${hotel.slug}/reserve?room=${room.id}`} className="mt-auto pt-6">
                      Request {room.name}
                    </ArrowLink>
                  ) : null}
                </li>
              ))}
            </ul>
          </Container>
        </section>
      ) : null}
    </ListingDetailView>
  );
}
