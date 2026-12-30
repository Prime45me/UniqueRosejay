'use client';

import { useState } from 'react';
import { ProductImage } from '@/components/store/ProductImage';
import { ImageViewerTrigger } from '@/components/ui/ImageViewer';
import type { ApiImage } from '@/lib/store/types';

/** Main image + thumbnail rail. Lookbook products use a tall 3:4 frame; appliances 4:3. */
export function ProductGallery({ images, name, portrait }: { images: ApiImage[]; name: string; portrait: boolean }) {
  const [active, setActive] = useState(0);
  const current = images[active];

  return (
    <div className="space-y-4">
      <div className={`relative w-full overflow-hidden rounded-sm border border-hairline bg-surface ${portrait ? 'aspect-portrait max-h-[720px]' : 'aspect-landscape'}`}>
        <ProductImage key={current?.src} image={current} priority={active === 0} sizes="(min-width: 1024px) 680px, 100vw" className="animate-[fadeIn_250ms_ease-out]" />
        <ImageViewerTrigger images={images} index={active} onIndexChange={setActive} />
      </div>

      {images.length > 1 ? (
        <ul className="flex flex-wrap gap-3" aria-label={`${name} images`}>
          {images.map((image, index) => (
            <li key={`${image.src}-${index}`}>
              <button
                type="button"
                onClick={() => setActive(index)}
                aria-label={`Show image ${index + 1} of ${images.length}`}
                aria-pressed={index === active}
                className={`relative block h-20 w-24 overflow-hidden rounded-sm border transition ${
                  index === active ? 'border-ink ring-1 ring-ink' : 'border-hairline opacity-75 hover:opacity-100'
                }`}
              >
                <ProductImage image={image} sizes="96px" compact decorative />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
