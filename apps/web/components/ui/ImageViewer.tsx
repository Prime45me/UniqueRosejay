'use client';

import Image from 'next/image';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/ui/Icon';

export interface ViewerImage {
  src: string;
  alt: string;
  /** Intrinsic size when known; otherwise it is read from the file once it loads. */
  width?: number;
  height?: number;
  /** Short line shown under the enlarged image, such as the name of the piece or room. */
  caption?: string;
}

interface ImageViewerTriggerProps {
  /** One image, or a collection to move through with previous / next. */
  images: ViewerImage[];
  /** Position of the image this trigger covers. */
  index?: number;
  /** Disclosure repeated under every image, e.g. that photography is representative. */
  note?: string;
  /** Keeps a page gallery on the image the visitor last looked at. */
  onIndexChange?: (index: number) => void;
}

/**
 * Transparent button laid over an existing image frame (the parent must be `relative`). The page keeps
 * rendering its own image, so loading, cropping and placeholders are untouched; this only adds the
 * enlarged view. Never place it inside a link.
 */
export function ImageViewerTrigger({ images, index = 0, note, onIndexChange }: ImageViewerTriggerProps) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const image = images[index];

  const close = useCallback(() => {
    setOpen(false);
    // Safari does not focus buttons on click, so the browser alone cannot be relied on to restore focus.
    buttonRef.current?.focus({ preventScroll: true });
  }, []);

  if (!image) return null;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        aria-label={`View larger image: ${image.alt}`}
        onClick={() => setOpen(true)}
        className="group/viewer absolute inset-0 z-10 !cursor-zoom-in focus-visible:!-outline-offset-4"
      >
        <span className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-sm bg-canvas/90 text-ink transition-colors group-hover/viewer:bg-ink group-hover/viewer:text-canvas">
          <Icon name="expand" className="h-4 w-4" />
        </span>
      </button>
      {open ? <ImageViewer images={images} initialIndex={index} note={note} onIndexChange={onIndexChange} onClose={close} /> : null}
    </>
  );
}

const CONTROL =
  'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-sm border border-canvas/25 text-canvas transition-colors hover:bg-canvas hover:text-ink focus-visible:!outline-accent-light';

/** Distance in CSS pixels a finger must travel sideways to change image. */
const SWIPE = 50;

/**
 * Enlarged image in a native modal dialog: the browser puts it above everything, makes the page behind
 * it inert and closes it on Escape. Rendered in <body> so no frame or hover effect can clip it.
 */
function ImageViewer({
  images,
  initialIndex,
  note,
  onIndexChange,
  onClose
}: {
  images: ViewerImage[];
  initialIndex: number;
  note?: string;
  onIndexChange?: (index: number) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const touchRef = useRef<{ x: number; y: number } | null>(null);
  const [index, setIndex] = useState(initialIndex);
  const image = images[index];
  const several = images.length > 1;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const step = (by: number) => {
    if (!several) return;
    const next = (index + by + images.length) % images.length;
    setIndex(next);
    onIndexChange?.(next);
  };

  // Tidy up straight away; the browser's own `close` event can arrive a moment later.
  const dismiss = () => {
    dialogRef.current?.close();
    onClose();
  };

  return createPortal(
    <dialog
      ref={dialogRef}
      aria-label="Image viewer"
      onClose={onClose}
      onClick={(event) => {
        // Anything that is not the image, its caption or a control counts as outside.
        if (!(event.target as Element).closest('[data-viewer-content]')) dismiss();
      }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft') step(-1);
        else if (event.key === 'ArrowRight') step(1);
      }}
      onTouchStart={(event) => {
        // Ignore pinching, and panning around a page that is already zoomed in.
        const zoomed = (window.visualViewport?.scale ?? 1) > 1.01;
        touchRef.current = event.touches.length === 1 && !zoomed ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
      }}
      onTouchEnd={(event) => {
        const start = touchRef.current;
        touchRef.current = null;
        if (!start) return;
        const dx = event.changedTouches[0].clientX - start.x;
        const dy = event.changedTouches[0].clientY - start.y;
        if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-ink/95 p-0 text-canvas backdrop:bg-transparent open:animate-[fadeIn_220ms_ease-out]"
    >
      <div className="flex h-full flex-col gap-3 p-3 sm:gap-4 sm:p-6">
        <div className="flex justify-end">
          <button type="button" data-viewer-content onClick={dismiss} aria-label="Close image viewer" className={CONTROL}>
            <Icon name="close" className="h-5 w-5" />
          </button>
        </div>

        <ViewerPicture key={image.src} image={image} />

        <div className="flex min-h-[44px] items-center justify-center gap-4">
          {several ? (
            <button type="button" data-viewer-content onClick={() => step(-1)} aria-label="Previous image" className={CONTROL}>
              <Icon name="chevron-left" className="h-5 w-5" />
            </button>
          ) : null}
          <div data-viewer-content className="min-w-0 max-w-md flex-1 text-center">
            {image.caption ? <p className="font-display text-lg leading-snug">{image.caption}</p> : null}
            {several ? (
              <p className="font-mono text-xs tabular-nums text-canvas/75" aria-hidden>
                {index + 1} / {images.length}
              </p>
            ) : null}
            {note ? <p className="mt-1 text-xs leading-relaxed text-canvas/75">{note}</p> : null}
          </div>
          {several ? (
            <button type="button" data-viewer-content onClick={() => step(1)} aria-label="Next image" className={CONTROL}>
              <Icon name="chevron-right" className="h-5 w-5" />
            </button>
          ) : null}
        </div>
        {several ? (
          <p className="sr-only" aria-live="polite">
            Image {index + 1} of {images.length}: {image.alt}
          </p>
        ) : null}
      </div>
    </dialog>,
    document.body
  );
}

/**
 * The whole image, uncropped, in its own proportions. The box is sized to exactly what is visible, so
 * a click beside a tall or wide image is a click outside it, and small files are never blown up.
 */
function ViewerPicture({ image }: { image: ViewerImage }) {
  const [ratio, setRatio] = useState(image.width && image.height ? image.width / image.height : 4 / 3);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const box: CSSProperties = {
    aspectRatio: ratio,
    width: `min(100cqw, calc(100cqh * ${ratio})${image.width ? `, ${image.width}px` : ''})`
  };

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center [container-type:size]">
      {status === 'failed' ? (
        <p data-viewer-content role="alert" className="flex flex-col items-center gap-3 text-sm text-canvas/85">
          <Icon name="image" className="h-7 w-7 text-accent-light" />
          This photograph could not be loaded.
        </p>
      ) : (
        <div data-viewer-content className="relative" style={box}>
          {status === 'loading' ? <span aria-hidden className="absolute inset-0 animate-pulse rounded-sm bg-canvas/5" /> : null}
          <Image
            src={image.src}
            alt={image.alt}
            fill
            priority
            draggable={false}
            sizes="100vw"
            onLoad={({ currentTarget }) => {
              const { naturalWidth, naturalHeight } = currentTarget;
              if (naturalWidth && naturalHeight) setRatio(naturalWidth / naturalHeight);
              setStatus('ready');
            }}
            onError={() => setStatus('failed')}
            className={`rounded-sm object-contain transition-opacity duration-200 ${status === 'ready' ? 'opacity-100' : 'opacity-0'}`}
          />
        </div>
      )}
    </div>
  );
}
