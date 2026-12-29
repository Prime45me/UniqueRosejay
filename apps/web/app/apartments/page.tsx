import type { Metadata } from 'next';
import { EnquiryBand } from '@/components/enquiry/EnquiryBand';
import { REPRESENTATIVE_NOTE, RepresentativeNote, ShowcaseCard } from '@/components/stays/ShowcaseCard';
import { Container } from '@/components/ui/Container';
import { Media } from '@/components/ui/Media';
import { Kicker } from '@/components/ui/Typography';
import { getApartments } from '@/lib/content';
import { IMAGES } from '@/lib/demo/images';
import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Apartments',
  description: 'URJ Apartments: comfortable, well-considered homes. All apartments are currently occupied; general enquiries are welcome.',
  path: '/apartments'
});

export default async function ApartmentsPage() {
  const apartments = await getApartments();

  return (
    <Container className="py-6 lg:py-10">
      <section aria-labelledby="apartments-title" className="overflow-hidden rounded-sm bg-ink">
        <Media
          image={IMAGES.apartmentLivingSkyline}
          frameClassName="aspect-[3/4] sm:aspect-[16/9] lg:aspect-[16/7]"
          sizes="(min-width: 1280px) 1216px, 100vw"
          priority
          viewer={{ note: REPRESENTATIVE_NOTE }}
        >
          <div className="absolute inset-0 flex items-end bg-gradient-to-t from-black/85 via-black/20 to-transparent p-6 text-white sm:p-10 lg:p-14">
            <div className="max-w-3xl">
              <Kicker tone="light">URJ Apartments</Kicker>
              <h1 id="apartments-title" className="mt-3 font-display text-4xl font-semibold leading-tight sm:text-5xl lg:text-6xl">
                A place to feel at home.
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/85 sm:text-base">
                Homes shaped around light, comfort and the everyday rhythms of living well.
              </p>
            </div>
          </div>
        </Media>
      </section>
      <div className="mt-3">
        <RepresentativeNote />
      </div>

      <section
        aria-labelledby="occupancy-title"
        className="mt-10 grid grid-cols-1 gap-4 border-y border-hairline py-8 lg:grid-cols-12 lg:items-center lg:gap-12"
      >
        <div className="lg:col-span-5">
          <Kicker>Occupancy</Kicker>
          <h2 id="occupancy-title" className="mt-2 font-display text-3xl font-semibold text-ink">
            Currently fully occupied
          </h2>
        </div>
        <p className="text-sm leading-relaxed text-ink-muted lg:col-span-7">
          All URJ apartments are occupied, so there are no homes to let at present. The interiors below share the character we value in a
          home and are not a list of vacancies.
        </p>
      </section>

      <section aria-labelledby="interiors-title" className="py-14 lg:py-20">
        <div className="mb-8 max-w-2xl">
          <Kicker>Ways of living</Kicker>
          <h2 id="interiors-title" className="mt-2 font-display text-3xl font-semibold text-ink sm:text-4xl">
            Three interiors, three moods
          </h2>
        </div>
        <ul className="grid grid-cols-1 gap-x-8 gap-y-12 md:grid-cols-2 lg:grid-cols-3">
          {apartments.map((apartment) => (
            <li key={apartment.slug}>
              <ShowcaseCard showcase={apartment} href={`/apartments/${apartment.slug}`} />
            </li>
          ))}
        </ul>
      </section>

      <EnquiryBand kicker="Apartments" title="A question about Apartments?" href="/contact?area=apartments" cta="Send an enquiry">
        General enquiries are welcome. Sending one does not reserve a home or place you on a waiting list.
      </EnquiryBand>
    </Container>
  );
}
