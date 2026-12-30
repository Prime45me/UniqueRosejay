'use client';

import Image from 'next/image';
import { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { ApiImage } from '@/lib/store/types';

interface ProductImageProps {
  image: ApiImage | null | undefined;
  /** Responsive `sizes` hint for next/image. */
  sizes: string;
  priority?: boolean;
  className?: string;
  /** Small frames show the placeholder icon without its text. */
  compact?: boolean;
  /** For images whose meaning is already given by their button or link. */
  decorative?: boolean;
}

/** Fills its (positioned) frame with a product photograph, or a neutral placeholder if there is none or it cannot load. */
export function ProductImage({ image, sizes, priority = false, className = '', compact = false, decorative = false }: ProductImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (!image || failedSrc === image.src) {
    return (
      <span
        {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': 'Photograph not available' })}
        className={`absolute inset-0 flex flex-col items-center justify-center gap-2 text-center ${compact ? 'text-ink-subtle' : 'border border-dashed border-hairline text-accent'}`}
      >
        <Icon name="image" className={compact ? 'h-5 w-5' : 'h-6 w-6'} />
        {compact ? null : <span className="text-xs text-ink-muted">Photograph not available</span>}
      </span>
    );
  }
  return (
    <Image
      src={image.src}
      alt={decorative ? '' : image.alt}
      fill
      priority={priority}
      sizes={sizes}
      onError={() => setFailedSrc(image.src)}
      className={`object-cover ${className}`}
      style={image.focalPoint ? { objectPosition: image.focalPoint } : undefined}
    />
  );
}
