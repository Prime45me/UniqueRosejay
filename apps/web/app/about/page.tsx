import type { Metadata } from 'next';
import { EnquiryBand } from '@/components/enquiry/EnquiryBand';
import { REPRESENTATIVE_NOTE, RepresentativeNote } from '@/components/stays/ShowcaseCard';
import { ArrowLink, ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Media } from '@/components/ui/Media';
import { Kicker } from '@/components/ui/Typography';
import { IMAGES } from '@/lib/demo/images';
import { pageMetadata } from '@/lib/seo';
import { SITE } from '@/lib/site';
import { getSiteDetails } from '@/lib/siteDetails';

export const metadata: Metadata = pageMetadata({
  title: 'About Us',
  description: `About ${SITE.name} (${SITE.abbreviation}): one business bringing together a fashion and home appliance Store, Hotels and Apartments.`,
  path: '/about'
});

/* Copy is limited to client-confirmed facts (docs/ASSUMPTIONS.md): name, business areas, Store scope,
   one shared administration, international intent. Do not add history, figures, awards or locations. */
const AREAS = [
  {
    title: 'Store',
    copy: 'Clothing, dresses, bags, shoes and wigs alongside ice chests, refrigerators and washing machines. A broad range, for the person and for the home.',
    href: '/store',
    cta: 'Visit the Store'
  },
  {
    title: 'Hotels',
    copy: 'Hospitality with a sense of place, where rooms, dining and welcome are considered together.',
    href: '/hotels',
    cta: 'Discover Hotels'
  },
  {
    title: 'Apartments',
    copy: 'Homes shaped around comfort and everyday living.',
    href: '/apartments',
    cta: 'Explore Apartments'
  }
];

export default async function AboutPage() {
  const { apartmentRequestsOpen } = await getSiteDetails();
  return (
    <Container className="space-y-16 py-12 lg:space-y-20 lg:py-16">
      <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <Kicker>About {SITE.abbreviation}</Kicker>
          <h1 className="mt-2 text-4xl font-semibold leading-tight text-ink sm:text-5xl">One name for how you dress, stay and live</h1>
          <p className="mt-5 text-base leading-relaxed text-ink-muted">
            {SITE.name} ({SITE.abbreviation}) works across retail, hospitality and residential property. Each area has its own character, and
            all three share the same attention to quality, comfort and good service.
          </p>
          <p className="mt-4 text-sm leading-relaxed text-ink-muted">
            Bringing them together means one place to look and one team to speak to, with an outlook that is international from the start.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="/store">Visit the Store</ButtonLink>
            <ButtonLink href="/contact" variant="secondary">
              Contact URJ
            </ButtonLink>
          </div>
        </div>

        <figure className="lg:col-span-6">
          <Media
            image={IMAGES.hotelExteriorEvening}
            frameClassName="aspect-[16/10] rounded-sm border border-hairline"
            sizes="(min-width: 1024px) 600px, 100vw"
            priority
            viewer={{ note: REPRESENTATIVE_NOTE }}
          />
          <figcaption className="mt-2">
            <RepresentativeNote />
          </figcaption>
        </figure>
      </div>

      <section aria-labelledby="about-areas" className="border-t border-hairline pt-10">
        <h2 id="about-areas" className="text-3xl font-semibold text-ink sm:text-4xl">
          Three areas, one enterprise
        </h2>
        <div className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-3">
          {AREAS.map((area) => (
            <div key={area.title} className="flex flex-col">
              <h3 className="font-display text-2xl font-semibold text-ink">{area.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">{area.copy}{area.href === '/apartments' && !apartmentRequestsOpen ? ' All apartments are currently occupied.' : ''}</p>
              <ArrowLink href={area.href} className="mt-auto pt-5">
                {area.cta}
              </ArrowLink>
            </div>
          ))}
        </div>
      </section>

      <EnquiryBand kicker="Contact" title="Speak to the URJ team" href="/contact" cta="Get in touch">
        Questions about a product, hospitality or a home all reach the same team. Tell us what you need and we will help you find the right
        answer.
      </EnquiryBand>
    </Container>
  );
}
