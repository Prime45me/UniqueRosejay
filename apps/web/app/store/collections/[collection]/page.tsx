import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { EnquiryBand } from '@/components/enquiry/EnquiryBand';
import { JsonLd } from '@/components/seo/JsonLd';
import { CategoryNav } from '@/components/store/CatalogueControls';
import { BuyableProducts } from '@/components/store/BuyableProducts';
import { LookbookGrid, LookbookNote } from '@/components/store/Lookbook';
import { Container } from '@/components/ui/Container';
import { ImageViewerTrigger } from '@/components/ui/ImageViewer';
import { Kicker } from '@/components/ui/Typography';
import { categoryDirectory } from '@/lib/content';
import { breadcrumbJsonLd, pageMetadata } from '@/lib/seo';
import { collectionHref, getCollection, itemsIn, storeCategoryFor } from '@/lib/store/collections';

type Params = { params: Promise<{ collection: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const collection = getCollection((await params).collection);
  if (!collection) return {};
  return pageMetadata({
    title: collection.seoTitle,
    description: collection.seoDescription,
    path: collectionHref(collection.slug),
    image: collection.cover
  });
}

export default async function CollectionPage({ params }: Params) {
  const collection = getCollection((await params).collection);
  if (!collection) notFound();

  return (
    <Container className="pb-16 pt-8 lg:pb-24 lg:pt-12">
      <JsonLd
        data={breadcrumbJsonLd([
          { name: 'Home', path: '/' },
          { name: 'Store', path: '/store' },
          { name: collection.title, path: collectionHref(collection.slug) }
        ])}
      />
      <div className="grid grid-cols-1 overflow-hidden rounded-sm border border-hairline bg-surface-elevated lg:grid-cols-12">
        <div className="flex flex-col justify-center p-6 sm:p-10 lg:col-span-6">
          <Kicker>The URJ Store</Kicker>
          <h1 className="mt-2 text-4xl font-semibold leading-[1.08] text-ink sm:text-5xl">{collection.title}</h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-ink-muted">{collection.description}</p>
        </div>
        <div className="relative h-64 bg-surface sm:h-72 lg:col-span-6 lg:h-80">
          <Image
            src={collection.cover.src}
            alt={collection.cover.alt}
            fill
            priority
            sizes="(min-width: 1024px) 640px, 100vw"
            className="object-cover"
            style={{ objectPosition: collection.cover.focalPoint }}
          />
          <ImageViewerTrigger images={[collection.cover]} />
        </div>
      </div>

      <div className="mt-8">
        <CategoryNav groups={categoryDirectory()} active={collection.slug} />
      </div>
      <BuyableProducts category={storeCategoryFor(collection.slug)} className="mt-12" />
      <h2 className="sr-only">Pieces in {collection.title}</h2>
      <div className="mt-8 space-y-6">
        <LookbookGrid items={itemsIn(collection.slug)} priority />
        <LookbookNote />
      </div>
      <div className="mt-16">
        <EnquiryBand kicker="Store enquiries" title="Looking for something in particular?" href="/contact?area=store" cta="Send an enquiry">
          Tell us the piece, size or colour you have in mind.
        </EnquiryBand>
      </div>
    </Container>
  );
}
