'use client';

import { useEffect, useRef, type ReactNode } from 'react';

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Accessible modal shell used by every admin dialog:
 * - Escape closes (unless busy), focus moves into the dialog and is trapped with Tab/Shift+Tab,
 * - focus returns to the element that opened it, and the page behind does not scroll.
 */
export function AdminDialog({
  open,
  onClose,
  labelledBy,
  describedBy,
  busy = false,
  size = 'md',
  children
}: {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  describedBy?: string;
  busy?: boolean;
  size?: 'md' | 'lg';
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const busyRef = useRef(busy);
  busyRef.current = busy;

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const autofocus = panel?.querySelector<HTMLElement>('[data-autofocus]') ?? panel?.querySelector<HTMLElement>(FOCUSABLE);
    autofocus?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (!busyRef.current) {
          event.preventDefault();
          closeRef.current();
        }
        return;
      }
      if (event.key !== 'Tab' || !panel) return;
      const focusable = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-admin-obsidian/55 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        className={`max-h-[92vh] w-full overflow-y-auto rounded-t-md border border-admin-line bg-white p-5 shadow-2xl sm:rounded-sm sm:p-6 ${
          size === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-md'
        }`}
      >
        {children}
      </div>
    </div>
  );
}

/** Dismissible success/error banner with a live-region role. */
export function FeedbackBanner({
  feedback,
  onDismiss
}: {
  feedback: { tone: 'positive' | 'negative'; text: string } | null;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (!feedback || feedback.tone !== 'positive') return;
    const timer = window.setTimeout(onDismiss, 6000);
    return () => window.clearTimeout(timer);
  }, [feedback, onDismiss]);

  if (!feedback) return null;
  return (
    <div
      role={feedback.tone === 'negative' ? 'alert' : 'status'}
      className={`flex items-start justify-between gap-3 rounded-sm border px-4 py-3 text-xs ${
        feedback.tone === 'positive'
          ? 'border-emerald-700/20 bg-emerald-50 text-emerald-900'
          : 'border-admin-wine/30 bg-admin-wine/5 text-admin-wine'
      }`}
    >
      <span className="leading-relaxed">{feedback.text}</span>
      <button
        type="button"
        onClick={onDismiss}
        className="shrink-0 rounded-sm font-mono text-[10px] uppercase tracking-[0.12em] focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-obsidian/40"
      >
        Dismiss
      </button>
    </div>
  );
}

/** Returns an error-envelope message from an API response body. */
export function apiErrorMessage(body: unknown, fallback: string): string {
  const err = (body as { error?: { message?: string; details?: { message?: string }[] } } | null)?.error;
  if (!err) return fallback;
  const detail = err.details?.[0]?.message;
  return detail && err.message === 'The request is invalid' ? detail : (err.message ?? fallback);
}
