import type { ReactNode } from 'react';
import Link from 'next/link';
import { EnquiryBand } from '@/components/enquiry/EnquiryBand';
import { REPRESENTATIVE_NOTE, RepresentativeNote } from '@/components/stays/ShowcaseCard';
import { ShowcaseGallery } from '@/components/stays/ShowcaseGallery';
import { Container } from '@/components/ui/Container';
import { Media } from '@/components/ui/Media';
import { Reveal } from '@/components/ui/Reveal';
import { Kicker } from '@/components/ui/Typography';
import type { Showcase } from '@/lib/types';

/** Showcase page shared by Hotels and Apartments: gallery, story, photographed themes, enquiry. */
export function ShowcaseDetail({
  showcase,
  division,
  basePath,
  spacesTitle,
  note,
  aside,
  enquiry
}: {
  showcase: Showcase;
  division: string;
  basePath: string;
  spacesTitle: string;
  note: string;
  aside?: ReactNode;
  enquiry: { title: string; text: string; cta: string };
}) {
  const spaceImages = showcase.spaces.map((space) => ({ ...space.image, caption: space.name }));

  return (
    <>
      <Container className="pt-5 lg:pt-7">
        <nav aria-label="Breadcrumb" className="mb-4 text-xs text-ink-muted">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link href={basePath} className="hover:text-ink">
                {division}
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li aria-current="page" className="text-ink">
              {showcase.name}
            </li>
          </ol>
        </nav>
        <ShowcaseGallery images={showcase.images} label={showcase.name} note={REPRESENTATIVE_NOTE}>
          <div className="pointer-events-none absolute inset-0 flex items-end bg-gradient-to-t from-black/85 via-black/20 to-transparent p-6 text-white sm:p-10 lg:p-14">
            <div className="max-w-3xl">
              <Kicker tone="light">{showcase.tagline}</Kicker>
              <h1 className="mt-2 font-display text-4xl font-semibold leading-tight sm:text-5xl lg:text-6xl">{showcase.name}</h1>
            </div>
          </div>
        </ShowcaseGallery>
        <div className="mt-3">
          <RepresentativeNote>{note}</RepresentativeNote>
        </div>
      </Container>

      <Container
        as="section"
        className="grid grid-cols-1 gap-8 py-14 lg:grid-cols-12 lg:gap-12 lg:py-20"
        aria-label={`About ${showcase.name}`}
      >
        <p className="font-display text-2xl leading-snug text-ink sm:text-3xl lg:col-span-7">{showcase.summary}</p>
        <div className="lg:col-span-5">
          <p className="text-sm leading-relaxed text-ink-muted">{showcase.story}</p>
          {aside}
        </div>
      </Container>

      {showcase.aerial ? (
        <Container as="section" className="pb-14 lg:pb-20" aria-label="From above">
          <Media
            image={showcase.aerial}
            frameClassName="aspect-[4/3] rounded-sm sm:aspect-[16/7]"
            sizes="(min-width: 1280px) 1216px, 100vw"
            viewer={{ note: REPRESENTATIVE_NOTE }}
          />
        </Container>
      ) : null}

      <section className="border-y border-hairline bg-surface py-14 lg:py-20" aria-labelledby="spaces-title">
        <Container>
          <h2 id="spaces-title" className="max-w-2xl font-display text-3xl font-semibold text-ink sm:text-4xl">
            {spacesTitle}
          </h2>
          <Reveal
            as="ul"
            className={`mt-8 grid grid-cols-1 gap-x-8 gap-y-10 sm:grid-cols-2 ${showcase.spaces.length === 3 ? 'lg:grid-cols-3' : ''}`}
          >
            {showcase.spaces.map((space, index) => (
              <li key={space.name}>
                <Media
                  image={space.image}
                  frameClassName="aspect-[4/3] rounded-sm"
                  sizes="(min-width: 1024px) 590px, (min-width: 640px) 50vw, 100vw"
                  viewer={{ images: spaceImages, index, note: REPRESENTATIVE_NOTE }}
                />
                <Kicker className="mt-4">{space.kicker}</Kicker>
                <h3 className="mt-1 font-display text-2xl font-semibold text-ink">{space.name}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">{space.description}</p>
              </li>
            ))}
          </Reveal>
        </Container>
      </section>

      <Container className="py-14 lg:py-20">
        <EnquiryBand kicker={division} title={enquiry.title} href={`${basePath}/${showcase.slug}/enquire`} cta={enquiry.cta}>
          {enquiry.text}
        </EnquiryBand>
      </Container>
    </>
  );
}
