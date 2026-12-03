import Image from 'next/image';
import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Icon } from '@/components/ui/Icon';
import { Kicker } from '@/components/ui/Typography';
import type { DemoApartment, DemoApartmentFeature } from '@/lib/types';

function SectionTitle({ kicker, title, copy }: { kicker: string; title: string; copy: string }) {
  return (
    <div className="max-w-2xl">
      <Kicker>{kicker}</Kicker>
      <h2 className="mt-2 font-display text-3xl font-semibold text-ink sm:text-4xl">{title}</h2>
      <p className="mt-3 text-sm leading-relaxed text-ink-muted">{copy}</p>
    </div>
  );
}

function FeatureList({ items }: { items: DemoApartmentFeature[] }) {
  return (
    <ul className="mt-6 grid grid-cols-1 gap-x-8 md:grid-cols-2">
      {items.map((item) => (
        <li key={item.name} className="border-t border-hairline py-4">
          <h3 className="text-sm font-semibold text-ink">{item.name}</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{item.description}</p>
        </li>
      ))}
    </ul>
  );
}

export function ApartmentDetailSections({
  apartment,
  arrangementLabel
}: {
  apartment: DemoApartment;
  arrangementLabel: string;
}) {
  const amenities = apartment.amenities ?? [];
  const spaces = apartment.spaces ?? [];
  const facilities = apartment.facilities ?? [];
  const services = apartment.services ?? [];
  const policyNotes = apartment.policyNotes ?? [];

  return (
    <>
      <section id="layout" className="scroll-mt-24 py-14 lg:py-20">
        <Container>
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-5">
              <SectionTitle
                kicker="The layout"
                title="Room to make your own"
                copy="An illustrative outline of the space. Floor plans, room dimensions and access details have not been verified."
              />
              <p className="mt-5 text-sm leading-relaxed text-ink-muted">{apartment.layoutDescription}</p>
            </div>
            <div className="lg:col-span-7">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: 'Bedrooms · sample', value: apartment.bedrooms },
                  { label: 'Bathrooms · sample', value: apartment.bathrooms },
                  { label: 'Floor area · sample', value: `${apartment.areaSqm} m²` },
                  { label: 'Furnishing · sample', value: apartment.furnishing }
                ].map((item) => (
                  <div key={item.label} className="border-y border-hairline py-4">
                    <p className="text-[10px] leading-tight text-ink-subtle">{item.label}</p>
                    <p className="mt-2 font-display text-lg font-semibold text-ink">{item.value}</p>
                  </div>
                ))}
              </div>
              <details className="mt-6 border-y border-hairline py-4">
                <summary className="cursor-pointer text-sm font-medium text-ink">
                  Layout and access questions to confirm
                </summary>
                <ul className="mt-4 grid grid-cols-1 gap-2 text-sm text-ink-muted sm:grid-cols-2">
                  {['Verified floor plan', 'Bed configuration', 'Occupancy limits', 'Accessibility details'].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                      <span>{item}: to be confirmed</span>
                    </li>
                  ))}
                </ul>
              </details>
            </div>
          </div>
        </Container>
      </section>

      {spaces.length || amenities.length ? (
        <section id="interiors" className="scroll-mt-24 bg-surface py-14 lg:py-20">
          <Container>
            <SectionTitle
              kicker="Inside the residence"
              title="Spaces for everyday living"
              copy="Photography is illustrative stock imagery, not a record of this residence. Each room and fitting needs confirmation."
            />
            {spaces.length ? (
              <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {spaces.map((space) => (
                  <article key={space.name} className="overflow-hidden border-b border-hairline pb-5">
                    <div className="relative aspect-[4/3] overflow-hidden rounded-sm bg-canvas">
                      <Image
                        src={space.image.src}
                        alt={space.image.alt}
                        fill
                        sizes="(min-width: 1024px) 380px, (min-width: 768px) 50vw, 100vw"
                        className="object-cover"
                        style={space.image.focalPoint ? { objectPosition: space.image.focalPoint } : undefined}
                      />
                    </div>
                    <p className="mt-4 text-[10px] font-semibold uppercase tracking-wider text-accent">Illustrative photo</p>
                    <h3 className="mt-1 font-display text-xl font-semibold text-ink">{space.name}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-muted">{space.description}</p>
                  </article>
                ))}
              </div>
            ) : null}
            {amenities.length ? (
              <div className="mt-8 border-t border-hairline pt-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">In-unit feature examples · unverified</h3>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {amenities.map((amenity) => (
                    <li key={amenity} className="border border-hairline bg-canvas px-3 py-2 text-xs text-ink-muted">
                      {amenity}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Container>
        </section>
      ) : null}

      {facilities.length ? (
        <section id="facilities" className="scroll-mt-24 py-14 lg:py-20">
          <Container>
            <SectionTitle
              kicker="The building"
              title="Shared spaces and facilities"
              copy="These are examples of information to confirm with an operator; none of the facilities is verified."
            />
            <FeatureList items={facilities} />
          </Container>
        </section>
      ) : null}

      {services.length ? (
        <section id="services" className="scroll-mt-24 bg-surface py-14 lg:py-20">
          <Container>
            <SectionTitle
              kicker="Residential services"
              title="The practical details"
              copy="Availability, operating arrangements and any charges remain unconfirmed."
            />
            <FeatureList items={services} />
          </Container>
        </section>
      ) : null}

      <section id="location" className="scroll-mt-24 py-14 lg:py-20">
        <Container>
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <SectionTitle
                kicker="Location"
                title="A sense of place"
                copy="No specific address, nearby destinations, transport links or travel times have been verified."
              />
            </div>
            <div className="border-y border-hairline py-6 lg:col-span-7 lg:py-8">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-accent">Sample location · not verified</p>
              <h3 className="mt-2 font-display text-2xl font-semibold text-ink">{apartment.locationLabel}</h3>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-muted">{apartment.locationDescription}</p>
              <p className="mt-5 border-t border-hairline pt-4 text-xs text-ink-subtle">
                Address, neighborhood amenities and directions: to be confirmed.
              </p>
            </div>
          </div>
        </Container>
      </section>

      <section id="arrangement" className="scroll-mt-24 bg-surface py-14 lg:py-20">
        <Container>
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              <SectionTitle
                kicker="Arrangement"
                title="Clear terms come first"
                copy="The category is shown only to demonstrate the filter and profile interface."
              />
            </div>
            <div className="border-y border-hairline py-6 lg:col-span-7 lg:py-8">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-accent">Category example · not an offer</p>
              <h3 className="mt-2 font-display text-2xl font-semibold text-ink">{arrangementLabel}</h3>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-muted">{apartment.arrangementDescription}</p>
              <p className="mt-5 border-t border-hairline pt-4 text-xs text-ink-subtle">
                Rates, availability, stay length, deposit, payment and cancellation terms: to be confirmed.
              </p>
            </div>
          </div>
        </Container>
      </section>

      {policyNotes.length ? (
        <section id="policies" className="scroll-mt-24 py-14 lg:py-20">
          <Container>
            <SectionTitle
              kicker="Policies"
              title="No house rules are assumed"
              copy="Important resident policies remain open until URJ confirms them."
            />
            <details className="mt-6 max-w-3xl border-y border-hairline py-4">
              <summary className="cursor-pointer text-sm font-medium text-ink">
                View policy topics to confirm
              </summary>
              <dl className="mt-4 divide-y divide-hairline">
                {policyNotes.map((note) => (
                  <div key={note.label} className="flex flex-col gap-1 py-3 sm:flex-row sm:justify-between sm:gap-6">
                    <dt className="text-sm text-ink-muted">{note.label}</dt>
                    <dd className="text-sm font-medium text-ink">{note.value}</dd>
                  </div>
                ))}
              </dl>
            </details>
          </Container>
        </section>
      ) : null}

      <section id="enquire" className="scroll-mt-24 bg-ink py-12 text-canvas sm:py-16">
        <Container>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-12 sm:items-center">
            <div className="sm:col-span-8">
              <Kicker tone="light">Next steps · preview only</Kicker>
              <h2 className="mt-2 font-display text-3xl font-semibold sm:text-4xl">Enquiries are not open yet.</h2>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/75">
                The preview form is disabled. Nothing is sent or stored, and this residence is not available to book.
              </p>
            </div>
            <div className="sm:col-span-4 sm:flex sm:justify-end">
              <ButtonLink href={`/apartments/${apartment.slug}/enquire?type=stay`} variant="inverse" arrow>
                View enquiry preview
              </ButtonLink>
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
