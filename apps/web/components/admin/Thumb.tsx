'use client';

import { useState } from 'react';
import { Icon } from '@/components/ui/Icon';

/** Thumbnail that degrades to a clear placeholder when the source cannot be loaded. */
export function Thumb({ src, alt, className }: { src: string; alt: string; className: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (failedSrc === src) {
    return (
      <div className={`flex flex-col items-center justify-center gap-0.5 bg-admin-wine/5 text-admin-wine ${className}`} role="img" aria-label={`Image unavailable: ${alt}`}>
        <Icon name="alert" className="h-4 w-4" />
        <span className="font-mono text-[8px] uppercase tracking-[0.1em]">Missing</span>
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading="lazy" onError={() => setFailedSrc(src)} className={`object-cover ${className}`} />;
}
