import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { EnquiryBand } from '@/components/enquiry/EnquiryBand';
import { REPRESENTATIVE_NOTE, RepresentativeNote } from '@/components/stays/ShowcaseCard';
import { JsonLd } from '@/components/seo/JsonLd';
import { CollectionTiles } from '@/components/store/Lookbook';
import { ArrowLink, ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Icon, type IconName } from '@/components/ui/Icon';
import { NewArrivals } from '@/components/store/NewArrivals';
import { Media } from '@/components/ui/Media';
import { Reveal } from '@/components/ui/Reveal';
import { Kicker, SectionHeader } from '@/components/ui/Typography';
import { getStoreCategories } from '@/lib/content';
import { IMAGES } from '@/lib/demo/images';
import { pageMetadata, siteJsonLd } from '@/lib/seo';
import { SITE } from '@/lib/site';
import type { StoreCategory } from '@/lib/types';

export const metadata: Metadata = pageMetadata({
  title: `${SITE.name} (${SITE.abbreviation}) | Fashion, Appliances, Hotels & Apartments`,
  description:
    'Shop women’s, men’s and children’s clothing, bags, shoes, wigs and home appliances with Unique RoseJay Enterprises (URJ), and discover our Hotels and Apartments.',
  path: '/',
  absoluteTitle: true
});

const VERTICALS: { index: string; icon: IconName; title: string; copy: string; href: string; cta: string }[] = [
  {
    index: '01',
    icon: 'bag',
    title: 'Store',
    copy: 'Clothing for women, men and children, bags and shoes, wigs, ice chests, refrigerators and washing machines.',
    href: '/store',
    cta: 'Enter the Store'
  },
  {
    index: '02',
    icon: 'bed',
    title: 'Hotels',
    copy: 'Hospitality with a sense of place, from calm rooms to a table in the open air.',
    href: '/hotels',
    cta: 'Discover Hotels'
  },
  {
    index: '03',
    icon: 'building',
    title: 'Apartments',
    copy: 'Comfortable homes shaped around light, space and everyday living.',
    href: '/apartments',
    cta: 'Explore Apartments'
  }
];

const STAYS = [
  {
    kicker: 'Hotels',
    title: 'Evenings that arrive slowly',
    copy: 'Warm light, quiet rooms and service that notices. Explore the hospitality URJ stands for.',
    image: IMAGES.hotelExteriorEvening,
    href: '/hotels',
    cta: 'Discover Hotels'
  },
  {
    kicker: 'Apartments',
    title: 'Rooms that let the day in',
    copy: 'Interiors with space to settle. All URJ apartments are currently occupied; general enquiries are welcome.',
    image: IMAGES.apartmentLivingSkyline,
    href: '/apartments',
    cta: 'Explore Apartments'
  }
];

function CategoryFeature({ category }: { category: StoreCategory }) {
  return (
    <Link
      href={`/store?category=${category.slug}`}
      className="group grid grid-cols-1 overflow-hidden rounded-sm border border-hairline bg-surface-elevated transition-colors hover:border-ink-subtle sm:grid-cols-12"
    >
      <Media
        image={category.image}
        frameClassName="aspect-landscape sm:col-span-6 sm:aspect-auto sm:min-h-[17rem]"
        sizes="(min-width: 1024px) 300px, (min-width: 640px) 50vw, 100vw"
        imageClassName="transition-transform duration-500 group-hover:scale-[1.02]"
      />
      <div className="flex flex-col justify-between p-6 sm:col-span-6 sm:p-8">
        <div>
          <h3 className="font-display text-3xl font-semibold leading-tight text-ink">{category.name}</h3>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted">{category.description}</p>
        </div>
        <span className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
          View category <Icon name="arrow-right" className="h-3.5 w-3.5" />
        </span>
      </div>
    </Link>
  );
}

export default async function HomePage() {
  const categories = await getStoreCategories();
  const fashion = categories.filter((category) => category.group === 'fashion-beauty');
  const appliances = categories.filter((category) => category.group === 'home-appliances');
  const [clothing, ...accessories] = fashion;

  return (
    <>
      <JsonLd data={siteJsonLd()} />
      {/* 1 · Split editorial hero */}
      <Container as="section" className="pb-12 pt-8 lg:pb-16 lg:pt-12">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="flex flex-col justify-between py-2 lg:col-span-5 lg:py-4">
            <div>
              <Kicker>Unique RoseJay Enterprises</Kicker>
              <h1 className="mt-4 text-5xl font-semibold leading-[1.04] tracking-tight text-ink sm:text-6xl lg:text-[4rem]">
                Shop. Hotels. Apartments.
              </h1>
              <p className="mt-5 max-w-md text-base leading-relaxed text-ink-muted">
                What you wear, where you stay and how you live. URJ brings fashion, home essentials, hospitality and homes together in one
                place.
              </p>
            </div>
            <div className="mt-8 space-y-5 border-t border-hairline pt-8">
              <div className="flex flex-wrap items-center gap-3">
                <ButtonLink href="/store" arrow>
                  Explore the Store
                </ButtonLink>
                <ButtonLink href="/hotels" variant="secondary">
                  Discover Hotels
                </ButtonLink>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <Media
              image={IMAGES.heroLifestyle}
              frameClassName="h-72 rounded-sm border border-hairline sm:h-96 lg:h-full lg:min-h-[440px]"
              sizes="(min-width: 1280px) 760px, (min-width: 1024px) 58vw, 100vw"
              priority
              viewer
            />
          </div>
        </div>
      </Container>

      {/* 2 · Three business areas */}
      <section aria-label="URJ business areas" className="border-y border-hairline bg-surface-elevated">
        <Container>
          <ul className="grid grid-cols-1 divide-y divide-hairline md:grid-cols-3 md:divide-x md:divide-y-0">
            {VERTICALS.map((vertical, index) => (
              <li
                key={vertical.title}
                className={`flex flex-col justify-between py-8 ${index === 0 ? 'md:pr-8' : index === 1 ? 'md:px-8' : 'md:pl-8'}`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-accent">{vertical.index}</span>
                    <Icon name={vertical.icon} className="h-4 w-4 text-ink-muted" />
                  </div>
                  <h2 className="mt-3 text-2xl font-semibold text-ink">{vertical.title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-ink-muted">{vertical.copy}</p>
                </div>
                <ArrowLink href={vertical.href} className="mt-5">
                  {vertical.cta}
                </ArrowLink>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      {/* Newest products: streamed in, so the page never waits for the catalogue */}
      <Suspense fallback={null}>
        <NewArrivals className="mx-auto w-full max-w-site px-4 pt-16 sm:px-6 lg:px-8 lg:pt-20" />
      </Suspense>

      {/* Store sections */}
      <Container as="section" className="pt-16 lg:pt-20">
        <SectionHeader kicker="The Store" title="Shop by section" action={<ArrowLink href="/store">Enter the Store</ArrowLink>} />
        <div className="mt-8">
          <CollectionTiles />
        </div>
      </Container>

      {/* 3 · Chapter 01 — Fashion & Beauty */}
      <Container as="section" className="py-16 lg:py-20">
        <SectionHeader
          kicker="Fashion & Beauty"
          title="Dressed for the day, ready for the evening"
          action={<ArrowLink href="/store?category=fashion-beauty">View Fashion &amp; Beauty</ArrowLink>}
        />

        <Reveal as="div" className="mt-8 grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12 lg:gap-8">
          <Link
            href={`/store?category=${clothing.slug}`}
            className="group relative overflow-hidden rounded-sm border border-hairline lg:col-span-6"
          >
            <Media
              image={IMAGES.editorialFashionLookbook}
              frameClassName="h-full min-h-[460px] lg:min-h-[600px]"
              sizes="(min-width: 1024px) 600px, 100vw"
              imageClassName="transition-transform duration-500 group-hover:scale-[1.02]"
            >
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent p-6 pt-24 text-canvas sm:p-8 sm:pt-28">
                <h3 className="font-display text-3xl font-semibold leading-tight sm:text-4xl">{clothing.name}</h3>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-white/85">{clothing.description}</p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-accent-light">
                  View category <Icon name="arrow-right" className="h-3.5 w-3.5" />
                </span>
              </div>
            </Media>
          </Link>

          <div className="grid grid-cols-1 gap-6 lg:col-span-6 lg:gap-8">
            {accessories.map((category) => (
              <CategoryFeature key={category.slug} category={category} />
            ))}
          </div>
        </Reveal>
      </Container>

      {/* 4 · Chapter 02 — Home & Cooling Appliances */}
      <section className="border-y border-hairline bg-surface py-16 lg:py-20">
        <Container>
          <div className="grid grid-cols-1 items-center gap-8 border-b border-hairline pb-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <Kicker>Home &amp; Cooling Appliances</Kicker>
              <h2 className="mt-2 text-3xl font-semibold text-ink sm:text-4xl">The hard-working side of home</h2>
              <p className="mt-3 text-sm leading-relaxed text-ink-muted">
                Refrigerators, washing machines and ice chests: the pieces a household leans on every day, chosen with care.
              </p>
              <ButtonLink href="/store?category=home-appliances" arrow className="mt-6">
                View appliances
              </ButtonLink>
            </div>
            <Media
              image={IMAGES.editorialApplianceShowroom}
              frameClassName="aspect-wide rounded-sm border border-hairline bg-surface-elevated lg:col-span-7"
              sizes="(min-width: 1024px) 700px, 100vw"
              viewer
            />
          </div>

          <Reveal as="ul" className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {appliances.map((category) => (
              <li key={category.slug}>
                <Link
                  href={`/store?category=${category.slug}`}
                  className="group flex h-full flex-col overflow-hidden rounded-sm border border-hairline bg-surface-elevated transition-colors hover:border-ink-subtle"
                >
                  <Media
                    image={category.image}
                    frameClassName="aspect-landscape border-b border-hairline"
                    sizes="(min-width: 768px) 33vw, 100vw"
                    imageClassName="transition-transform duration-500 group-hover:scale-[1.02]"
                  />
                  <div className="flex flex-1 flex-col justify-between p-6">
                    <div>
                      <h3 className="font-display text-2xl font-semibold text-ink">{category.name}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-ink-muted">{category.description}</p>
                    </div>
                    <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
                      View category <Icon name="arrow-right" className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </Reveal>
        </Container>
      </section>

      {/* 5 · Hotels & Apartments */}
      <Container as="section" className="py-16 lg:py-20">
        <div className="max-w-2xl pb-8">
          <Kicker>Hotels &amp; Apartments</Kicker>
          <h2 className="mt-2 text-3xl font-semibold text-ink sm:text-4xl">Somewhere to stay, somewhere to live</h2>
        </div>

        <Reveal as="div" className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          {STAYS.map((stay) => (
            <article key={stay.href} className="flex flex-col overflow-hidden rounded-sm border border-hairline bg-surface-elevated">
              <Media
                image={stay.image}
                frameClassName="aspect-wide"
                sizes="(min-width: 1024px) 600px, 100vw"
                viewer={{ note: REPRESENTATIVE_NOTE }}
              />
              <div className="flex flex-1 flex-col items-start justify-between p-6 sm:p-8">
                <div>
                  <Kicker>{stay.kicker}</Kicker>
                  <h3 className="mt-2 font-display text-3xl font-semibold leading-tight text-ink">{stay.title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-ink-muted">{stay.copy}</p>
                </div>
                <ButtonLink href={stay.href} variant="outline" arrow className="mt-6">
                  {stay.cta}
                </ButtonLink>
              </div>
            </article>
          ))}
        </Reveal>
        <div className="mt-4">
          <RepresentativeNote />
        </div>

        <div className="mt-16">
          <EnquiryBand kicker="Contact" title="One team for every question" href="/contact" cta="Contact URJ">
            Whether it is a product, a stay or a home, tell us what you need and we will point you in the right direction.
          </EnquiryBand>
        </div>
      </Container>
    </>
  );
}
