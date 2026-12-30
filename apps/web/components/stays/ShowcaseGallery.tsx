'use client';

import Image from 'next/image';
import type { ReactNode } from 'react';
import { useState } from 'react';
import type { SiteImage } from '@/lib/types';
import { ImageViewerTrigger } from '@/components/ui/ImageViewer';
import { ImagePlaceholder } from '@/components/ui/Media';

export function ShowcaseGallery({
  images,
  label,
  note,
  children
}: {
  /** `caption` marks one photograph, e.g. as illustrative, on the page and in the enlarged view. */
  images: (SiteImage & { caption?: string })[];
  label: string;
  /** Disclosure repeated in the enlarged view. */
  note?: string;
  children?: ReactNode;
}) {
  const [active, setActive] = useState(0);
  const image = images[active];

  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-sm bg-surface sm:aspect-[16/8] lg:aspect-[16/7]">
        {image ? (
          <Image
            key={image.src}
            src={image.src}
            alt={image.alt}
            fill
            priority={active === 0}
            sizes="(min-width: 1280px) 1216px, 100vw"
            className="object-cover animate-[fadeIn_250ms_ease-out]"
            style={image.focalPoint ? { objectPosition: image.focalPoint } : undefined}
          />
        ) : (
          <ImagePlaceholder label={`${label} photograph`} />
        )}
        {children}
        {image?.caption ? (
          <span className="pointer-events-none absolute left-3 top-3 rounded-sm bg-canvas/90 px-2 py-1 text-caption font-medium text-ink">
            {image.caption}
          </span>
        ) : null}
        <ImageViewerTrigger images={images} index={active} note={note} onIndexChange={setActive} />
      </div>

      {images.length > 1 ? (
        <ul className="flex flex-wrap gap-2.5" aria-label={`${label} photo gallery`}>
          {images.map((photo, index) => (
            <li key={`${photo.src}-${index}`}>
              <button
                type="button"
                onClick={() => setActive(index)}
                aria-label={`Show photo ${index + 1} of ${images.length}`}
                aria-pressed={index === active}
                className={`relative block h-16 w-24 overflow-hidden rounded-sm border transition sm:h-20 sm:w-28 ${
                  index === active ? 'border-ink ring-1 ring-ink' : 'border-hairline opacity-75 hover:opacity-100'
                }`}
              >
                <Image
                  src={photo.src}
                  alt=""
                  fill
                  sizes="112px"
                  className="object-cover"
                  style={photo.focalPoint ? { objectPosition: photo.focalPoint } : undefined}
                />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
