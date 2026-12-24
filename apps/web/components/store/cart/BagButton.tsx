'use client';

import Link from 'next/link';
import { useCart } from '@/components/store/cart/CartProvider';
import { Icon } from '@/components/ui/Icon';

const className =
  'inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-sm bg-ink px-4 text-xs font-semibold tracking-wide text-canvas transition-colors hover:bg-ink-hover';

/**
 * The header's primary action. "Bag (N)" opens the cart drawer; while online ordering is closed (or
 * the Store cannot be reached) it is an "Enquire" link, so visitors are never offered a bag they cannot use.
 */
export function BagButton() {
  const { cart, status, open, isOpen } = useCart();
  const count = cart?.itemCount ?? 0;

  if (status !== 'loading' && !cart?.orderingEnabled && count === 0) {
    return (
      <Link href="/contact" className={className}>
        <Icon name="mail" className="h-3.5 w-3.5" />
        Enquire
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={open}
      aria-haspopup="dialog"
      aria-expanded={isOpen}
      aria-label={`Open bag, ${count} ${count === 1 ? 'item' : 'items'}`}
      disabled={status === 'loading'}
      className={`${className} ${status === 'loading' ? 'invisible' : ''}`}
    >
      <Icon name="bag" className="h-3.5 w-3.5" />
      <span className="tabular-nums">Bag ({count})</span>
    </button>
  );
}
