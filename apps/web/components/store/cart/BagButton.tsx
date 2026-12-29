'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCart } from '@/components/store/cart/CartProvider';
import { Icon } from '@/components/ui/Icon';

const className =
  'inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-sm bg-ink px-4 text-xs font-semibold tracking-wide text-canvas transition-colors hover:bg-ink-hover';

/**
 * The header's primary action. "Basket (N)" opens the basket drawer; while online ordering is closed (or
 * the Store cannot be reached) it is an "Enquire" link, so visitors are never offered a basket they cannot use.
 */
export function BagButton() {
  const { cart, status, open, isOpen } = useCart();
  const pathname = usePathname();
  const count = cart?.itemCount ?? 0;
  const label = <span className="tabular-nums">Basket ({count})</span>;

  if (status !== 'loading' && !cart?.orderingEnabled && count === 0) {
    return (
      <Link href="/contact" className={className}>
        <Icon name="mail" className="h-3.5 w-3.5" />
        Enquire
      </Link>
    );
  }

  // The basket page already shows everything the drawer would.
  if (pathname === '/store/basket' && status !== 'loading') {
    return (
      <Link href="/store/basket" aria-current="page" className={className}>
        <Icon name="bag" className="h-3.5 w-3.5" />
        {label}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={open}
      aria-haspopup="dialog"
      aria-expanded={isOpen}
      aria-label={`Open basket, ${count} ${count === 1 ? 'item' : 'items'}`}
      disabled={status === 'loading'}
      className={`${className} ${status === 'loading' ? 'invisible' : ''}`}
    >
      <Icon name="bag" className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}
