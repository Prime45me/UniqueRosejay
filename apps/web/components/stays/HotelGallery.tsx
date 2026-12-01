'use client';

import Image from 'next/image';
import { useState } from 'react';
import type { SiteImage } from '@/lib/types';
import { ImagePlaceholder } from '@/components/ui/Media';

export function HotelGallery({ images, label }: { images: SiteImage[]; label: string }) {
  const [active, setActive] = useState(0);
  const image = images[active];

  return (
    <div className="space-y-3">
      <div className="relative aspect-[16/10] overflow-hidden rounded-sm border border-hairline bg-surface">
        {image ? (
          <Image
            key={image.src}
            src={image.src}
            alt={image.alt}
            fill
            priority={active === 0}
            sizes="(min-width: 1024px) 1180px, 100vw"
            className="object-cover animate-[fadeIn_250ms_ease-out]"
            style={image.focalPoint ? { objectPosition: image.focalPoint } : undefined}
          />
        ) : (
          <ImagePlaceholder label={`${label} photograph to be supplied`} />
        )}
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
