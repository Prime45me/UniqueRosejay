import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import type { ViewerImage } from '@/components/ui/ImageViewer';
import { Media } from '@/components/ui/Media';
import { COLLECTIONS, collectionHref, type LookbookItem } from '@/lib/store/collections';

/** Large photographic links to the Store sections. */
export function CollectionTiles() {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
      {COLLECTIONS.map((collection, index) => (
        <li key={collection.slug} className={index === 0 ? 'col-span-2 lg:col-span-1' : ''}>
          <Link href={collectionHref(collection.slug)} className="group block overflow-hidden rounded-sm border border-hairline">
            <Media
              image={collection.cover}
              frameClassName={index === 0 ? 'aspect-landscape lg:aspect-portrait' : 'aspect-portrait'}
              sizes="(min-width: 1024px) 240px, 50vw"
              imageClassName="transition-transform duration-700 ease-out group-hover:scale-[1.04]"
            >
              <span className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/75 to-transparent p-4 pt-16 font-display text-2xl font-semibold text-canvas">
                {collection.name}
                <Icon name="arrow-right" className="h-4 w-4" />
              </span>
            </Media>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The photograph opens the image viewer; the rest of the card leads to an enquiry about the piece. */
function LookbookCard({ item, priority, gallery, index }: { item: LookbookItem; priority: boolean; gallery: ViewerImage[]; index: number }) {
  const idea = item.source === 'style';
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-sm border border-hairline bg-surface-elevated transition-colors hover:border-ink-subtle">
      <Media
        image={item.image}
        frameClassName="aspect-portrait border-b border-hairline"
        sizes="(min-width: 1024px) 300px, 50vw"
        priority={priority}
        viewer={{ images: gallery, index }}
        imageClassName="transition-transform duration-700 ease-out group-hover:scale-[1.04]"
      >
        {idea ? <span className="absolute left-2 top-2 rounded-sm bg-canvas/95 px-2 py-1 text-caption font-medium text-ink">Style idea</span> : null}
      </Media>
      <div className="flex flex-1 flex-col justify-between p-3 sm:p-5">
        <div>
          <h3 className="text-pretty text-sm font-semibold leading-snug text-ink sm:text-base">{item.name}</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">{item.description}</p>
        </div>
        <Link
          href={`/contact?area=store&item=${item.slug}`}
          aria-label={idea ? `Ask for something like: ${item.name}` : `Ask about: ${item.name}`}
          className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-accent after:absolute after:inset-0"
        >
          {idea ? 'Ask for similar' : 'Ask about this'} <Icon name="arrow-right" className="h-3.5 w-3.5" />
        </Link>
      </div>
    </article>
  );
}

export function LookbookGrid({ items, priority = false }: { items: LookbookItem[]; priority?: boolean }) {
  const gallery = items.map((item) => ({ ...item.image, caption: item.source === 'style' ? `${item.name} (style idea)` : item.name }));

  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-4">
      {items.map((item, index) => (
        <li key={item.slug}>
          <LookbookCard item={item} priority={priority && index < 4} gallery={gallery} index={index} />
        </li>
      ))}
    </ul>
  );
}

export function LookbookNote() {
  return (
    <p className="text-xs leading-relaxed text-ink-subtle">
      Photographs marked &ldquo;Style idea&rdquo; suggest a look and do not show specific items for sale. Ask us for prices, sizes and what is available.
    </p>
  );
}
