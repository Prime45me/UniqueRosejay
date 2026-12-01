import Image from 'next/image';
import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Icon } from '@/components/ui/Icon';
import { DemoLabel, Ledger, NoticePanel } from '@/components/ui/Notice';
import { Kicker } from '@/components/ui/Typography';
import type { DemoApartment, DemoApartmentFeature } from '@/lib/types';

function SectionTitle({ kicker, title, copy }: { kicker: string; title: string; copy: string }) {
  return (
    <div className="max-w-2xl">
      <Kicker>{kicker}</Kicker>
      <h2 className="mt-2 text-3xl font-semibold text-ink sm:text-4xl">{title}</h2>
      <p className="mt-3 text-sm leading-relaxed text-ink-muted">{copy}</p>
    </div>
  );
}

function FeatureList({ items }: { items: DemoApartmentFeature[] }) {
  return (
    <ul className="mt-5 space-y-3">
      {items.map((item) => (
        <li key={item.name} className="rounded-sm border border-hairline bg-surface-elevated p-4 sm:p-5">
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
      <section id="overview" className="scroll-mt-24 border-t border-hairline py-14 lg:py-18">
        <Container>
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <SectionTitle
                kicker="Residence concept"
                title="A profile with its own character"
                copy={apartment.propertyCharacter}
              />
              <p className="mt-5 text-sm leading-relaxed text-ink-muted">{apartment.summary}</p>
            </div>
            <div className="rounded-sm border border-hairline bg-surface-elevated p-6 sm:p-8 lg:col-span-7">
              <DemoLabel>Sample profile · details not verified</DemoLabel>
              <h3 className="mt-4 font-display text-2xl font-semibold text-ink">A clearer way to compare</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                This example shows how an apartment profile could explain its layout, fittings, building details, and
                open questions in one place. It is not a description of a confirmed URJ home.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                {amenities.map((amenity) => (
                  <span key={amenity} className="rounded-sm border border-hairline bg-canvas px-3 py-2 text-xs text-ink-muted">
                    {amenity} · example
                  </span>
                ))}
              </div>
            </div>
          </div>
        </Container>
      </section>

      <section id="layout" className="scroll-mt-24 bg-surface py-14 lg:py-18">
        <Container>
          <SectionTitle
            kicker="Layout & measurements"
            title="Understand the space"
            copy="The figures and layout narrative below are sample content only. Floor plans, room sizes, bed types, occupancy, and accessibility details need verification."
          />
          <div className="mt-7 grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              { label: 'Bedrooms · sample', value: apartment.bedrooms },
              { label: 'Bathrooms · sample', value: apartment.bathrooms },
              { label: 'Floor area · sample', value: `${apartment.areaSqm} m²` },
              { label: 'Furnishing · sample', value: apartment.furnishing }
            ].map((item) => (
              <div key={item.label} className="rounded-sm border border-hairline bg-surface-elevated p-4 sm:p-5">
                <p className="text-caption text-ink-subtle">{item.label}</p>
                <p className="mt-1.5 font-mono text-lg font-medium tabular-nums text-ink">{item.value}</p>
              </div>
            ))}
          </div>
          <p className="mt-5 max-w-3xl text-sm leading-relaxed text-ink-muted">{apartment.layoutDescription}</p>
          <Ledger
            className="mt-5 max-w-3xl"
            rows={[
              { label: 'Bed configuration', value: 'To be confirmed' },
              { label: 'Maximum occupancy', value: 'To be confirmed' },
              { label: 'Floor plan and accessibility', value: 'To be confirmed' },
              { label: 'Utilities', value: apartment.utilitiesIncluded ? 'Included · sample only' : 'Separate · sample only' }
            ]}
          />
        </Container>
      </section>

      {spaces.length || amenities.length ? (
        <section id="interiors" className="scroll-mt-24 border-t border-hairline py-14 lg:py-18">
          <Container>
            <SectionTitle
              kicker="Interior references"
              title="See the spaces in context"
              copy="Licensed stock photographs demonstrate the gallery and room-detail presentation. They are illustrative references, not verified photographs of this sample residence."
            />
            {spaces.length ? (
              <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {spaces.map((space) => (
                  <article key={space.name} className="overflow-hidden rounded-sm border border-hairline bg-surface-elevated">
                    <div className="relative aspect-[4/3] border-b border-hairline bg-surface">
                      <Image
                        src={space.image.src}
                        alt={space.image.alt}
                        fill
                        sizes="(min-width: 1024px) 380px, (min-width: 768px) 50vw, 100vw"
                        className="object-cover"
                        style={space.image.focalPoint ? { objectPosition: space.image.focalPoint } : undefined}
                      />
                    </div>
                    <div className="p-5">
                      <DemoLabel>Illustrative photo</DemoLabel>
                      <h3 className="mt-2 font-display text-xl font-semibold text-ink">{space.name}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-ink-muted">{space.description}</p>
                    </div>
                  </article>
                ))}
              </div>
            ) : null}
            {amenities.length ? (
              <div className={spaces.length ? 'mt-7' : 'mt-8'}>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">In-unit feature examples</h3>
                <ul className="mt-3 grid grid-cols-1 gap-2 text-sm text-ink-muted sm:grid-cols-2 lg:grid-cols-3">
                  {amenities.map((amenity) => (
                    <li key={amenity} className="flex items-start gap-2 rounded-sm border border-hairline bg-surface p-3">
                      <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                      <span>{amenity} · unverified</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Container>
        </section>
      ) : null}

      {facilities.length ? (
        <section id="facilities" className="scroll-mt-24 bg-surface py-14 lg:py-18">
          <Container>
            <SectionTitle
              kicker="Building & shared facilities"
              title="Know what is included"
              copy="These are examples of fields to verify with a property operator. They do not confirm that a facility exists at this residence."
            />
            <FeatureList items={facilities} />
          </Container>
        </section>
      ) : null}

      {services.length ? (
        <section id="services" className="scroll-mt-24 border-t border-hairline py-14 lg:py-18">
          <Container>
            <SectionTitle
              kicker="Property services"
              title="Get practical details"
              copy="Service availability, operating arrangements, and any associated charges remain unconfirmed."
            />
            <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
              <FeatureList items={services} />
            </div>
          </Container>
        </section>
      ) : null}

      <section id="location" className="scroll-mt-24 bg-surface py-14 lg:py-18">
        <Container>
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <SectionTitle
                kicker="Location"
                title="Set the scene, without guesswork"
                copy="Location details should help people understand a real property without implying an unverified address or proximity."
              />
            </div>
            <div className="rounded-sm border border-hairline bg-surface-elevated p-6 sm:p-8 lg:col-span-7">
              <DemoLabel>Sample location · not verified</DemoLabel>
              <h3 className="mt-3 font-display text-2xl font-semibold text-ink">{apartment.locationLabel}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">{apartment.locationDescription}</p>
              <p className="mt-4 border-t border-hairline pt-4 text-xs leading-relaxed text-ink-subtle">
                Exact address, neighborhood amenities, transport links, directions, and travel times are not provided.
              </p>
            </div>
          </div>
        </Container>
      </section>

      <section id="arrangement" className="scroll-mt-24 border-t border-hairline py-14 lg:py-18">
        <Container>
          <SectionTitle
            kicker="Rental arrangement"
            title="Terms should be explicit"
            copy="The arrangement category below is present only to demonstrate the filter and property-detail interface."
          />
          <div className="mt-6 max-w-3xl rounded-sm border border-hairline bg-surface-elevated p-5 sm:p-7">
            <DemoLabel>Category example · not an offer</DemoLabel>
            <h3 className="mt-3 font-display text-2xl font-semibold text-ink">{arrangementLabel}</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">{apartment.arrangementDescription}</p>
            <Ledger
              className="mt-5"
              rows={[
                { label: 'Rate and availability', value: 'To be confirmed' },
                { label: 'Minimum stay and deposit', value: 'To be confirmed' },
                { label: 'Payment, cancellation, and renewal', value: 'To be confirmed' }
              ]}
            />
          </div>
        </Container>
      </section>

      {policyNotes.length ? (
        <section id="policies" className="scroll-mt-24 bg-surface py-14 lg:py-18">
          <Container>
            <SectionTitle
              kicker="House rules & policies"
              title="No policy is assumed"
              copy="The sample profile leaves important operating and resident rules open until URJ confirms them."
            />
            <Ledger className="mt-6 max-w-3xl" rows={policyNotes} />
          </Container>
        </section>
      ) : null}

      <section id="enquire" className="scroll-mt-24 py-14 lg:py-18">
        <Container>
          <NoticePanel title="The enquiry flow is a non-submitting preview">
            No information is sent or stored. URJ has not confirmed the property, enquiry routing, rates, availability, or
            rental policies.
          </NoticePanel>
          <div className="mt-6 flex justify-center">
            <ButtonLink href={`/apartments/${apartment.slug}/enquire?type=stay`} arrow>
              Preview an enquiry
            </ButtonLink>
          </div>
        </Container>
      </section>
    </>
  );
}
