import type { ReactNode } from 'react';
import Link from 'next/link';
import { EnquiryBand } from '@/components/enquiry/EnquiryBand';
import { ShowcaseGallery } from '@/components/stays/ShowcaseGallery';
import { Container } from '@/components/ui/Container';
import { Icon } from '@/components/ui/Icon';
import { Kicker } from '@/components/ui/Typography';
import { DIVISIONS } from '@/lib/stays/division';
import { ILLUSTRATIVE_LABEL } from '@/lib/stays/format';
import type { ListingDetail, StayDivision } from '@/lib/stays/types';

/**
 * Page of one published hotel or apartment. A section appears only when URJ has supplied something for it.
 * `facts` sits under the description; `children` comes before the facilities.
 */
export function ListingDetailView({
  division,
  listing,
  facts,
  facilitiesKicker,
  closedText,
  children
}: {
  division: StayDivision;
  listing: ListingDetail;
  facts?: ReactNode;
  facilitiesKicker: string;
  /** Text of the enquiry section while reservation requests are closed. */
  closedText: string;
  children?: ReactNode;
}) {
  const { name, noun, basePath } = DIVISIONS[division];
  const base = `${basePath}/${listing.slug}`;
  const images = listing.images.map((image) => ({ ...image, caption: image.isIllustrative ? ILLUSTRATIVE_LABEL : undefined }));

  return (
    <>
      <Container className="pt-5 lg:pt-7">
        <nav aria-label="Breadcrumb" className="mb-4 text-xs text-ink-muted">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link href={basePath} className="hover:text-ink">
                {name}
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li aria-current="page" className="break-words text-ink">
              {listing.name}
            </li>
          </ol>
        </nav>
        <ShowcaseGallery images={images} label={listing.name} />
        {images.some((image) => image.caption) ? (
          <p className="mt-3 text-xs leading-relaxed text-ink-subtle">
            Images marked &ldquo;{ILLUSTRATIVE_LABEL}&rdquo; set the mood and do not show this {noun}.
          </p>
        ) : null}
      </Container>

      <Container as="section" className="grid grid-cols-1 gap-8 py-12 lg:grid-cols-12 lg:gap-12 lg:py-16" aria-labelledby={`${noun}-name`}>
        <div className="min-w-0 lg:col-span-7">
          <p className="flex items-center gap-1.5 text-kicker font-semibold uppercase text-accent">
            <Icon name="map-pin" className="h-4 w-4 shrink-0" />
            {listing.location}
          </p>
          <h1 id={`${noun}-name`} className="mt-3 break-words font-display text-4xl font-semibold leading-tight text-ink sm:text-5xl lg:text-6xl">
            {listing.name}
          </h1>
          <p className="mt-5 font-display text-2xl leading-snug text-ink">{listing.summary}</p>
        </div>
        <div className="min-w-0 lg:col-span-5 lg:pt-8">
          <p className="whitespace-pre-line break-words text-sm leading-relaxed text-ink-muted">{listing.description}</p>
          {facts}
        </div>
      </Container>

      {children}

      {listing.facilities.length ? (
        <Container as="section" className="pt-14 lg:pt-20" aria-labelledby="facilities-title">
          <Kicker>{facilitiesKicker}</Kicker>
          <h2 id="facilities-title" className="mt-2 font-display text-3xl font-semibold text-ink sm:text-4xl">
            Facilities
          </h2>
          <ul className="mt-6 grid grid-cols-1 gap-x-8 border-t border-hairline sm:grid-cols-2 lg:grid-cols-3">
            {listing.facilities.map((facility) => (
              <li key={facility} className="break-words border-b border-hairline py-3 text-sm text-ink">
                {facility}
              </li>
            ))}
          </ul>
        </Container>
      ) : null}

      <Container className="py-14 lg:py-20">
        {listing.reservationsOpen ? (
          <>
            <EnquiryBand kicker="Reservations" title="Request a stay" href={`${base}/reserve`} cta="Request a reservation">
              Send your dates and URJ will reply. A request is not a confirmed booking, and no payment is taken on this website.
            </EnquiryBand>
            <p className="mt-4 text-sm text-ink-muted">
              Have a question first?{' '}
              <Link href={`${base}/enquire`} className="font-semibold text-ink underline underline-offset-2 hover:text-accent">
                Send an enquiry
              </Link>
            </p>
          </>
        ) : (
          <EnquiryBand kicker={name} title={`Ask about ${listing.name}`} href={`${base}/enquire`} cta="Send an enquiry">
            {closedText}
          </EnquiryBand>
        )}
      </Container>
    </>
  );
}
