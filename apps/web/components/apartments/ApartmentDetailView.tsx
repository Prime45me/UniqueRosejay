import { ListingDetailView } from '@/components/stays/ListingDetailView';
import { Container } from '@/components/ui/Container';
import { Kicker } from '@/components/ui/Typography';
import { apartmentFacts } from '@/lib/apartments/facts';
import type { ApartmentDetail } from '@/lib/apartments/types';

/** Page of one published apartment: the shared listing page plus its recorded details. */
export function ApartmentDetailView({ apartment }: { apartment: ApartmentDetail }) {
  const facts = apartmentFacts(apartment);
  return (
    <ListingDetailView
      division="apartment"
      listing={apartment}
      facilitiesKicker="In the apartment"
      closedText="URJ apartments are currently occupied. An enquiry does not reserve a home or place you on a waiting list."
      facts={
        facts.length ? (
          <dl className="mt-6 divide-y divide-hairline border-y border-hairline text-sm">
            {facts.map(({ label, value }) => (
              <div key={label} className="flex justify-between gap-4 py-2.5">
                <dt className="text-ink-muted">{label}</dt>
                <dd className="min-w-0 break-words text-right font-medium text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        ) : null
      }
    >
      {apartment.otherDetails ? (
        <section className="border-y border-hairline bg-surface py-14 lg:py-16" aria-labelledby="details-title">
          <Container>
            <Kicker>Good to know</Kicker>
            <h2 id="details-title" className="mt-2 font-display text-3xl font-semibold text-ink sm:text-4xl">
              More about this apartment
            </h2>
            <p className="mt-5 max-w-3xl whitespace-pre-line break-words text-sm leading-relaxed text-ink-muted">{apartment.otherDetails}</p>
          </Container>
        </section>
      ) : null}
    </ListingDetailView>
  );
}
