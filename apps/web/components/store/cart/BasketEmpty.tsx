'use client';

import Link from 'next/link';
import { useCart, type EmptyReason } from '@/components/store/cart/CartProvider';
import { buttonClasses } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';

const TEXT: Record<NonNullable<EmptyReason> | 'empty', { title: string; detail: string }> = {
  empty: { title: 'Your basket is empty', detail: 'Pieces you add from the Store will appear here.' },
  expired: {
    title: 'Your basket has expired',
    detail: 'The items you left here are no longer saved. Please add them again from the Store.'
  },
  order_unconfirmed: {
    title: 'Your last order request may have reached us',
    detail: 'The connection dropped before we could show your reference. Please contact us before ordering the same items again.'
  }
};

/** Empty basket, with the reason when the customer may be expecting items in it. */
export function BasketEmpty({ onNavigate, className = '' }: { onNavigate?: () => void; className?: string }) {
  const { emptyReason } = useCart();
  const text = TEXT[emptyReason ?? 'empty'];
  return (
    <div className={`text-center ${className}`}>
      <Icon name="bag" className="mx-auto h-7 w-7 text-accent" />
      <p className="mt-4 font-display text-2xl font-semibold text-ink">{text.title}</p>
      <p className="mx-auto mt-2 max-w-sm text-sm text-ink-muted">{text.detail}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/store" onClick={onNavigate} className={buttonClasses('primary')}>
          Browse the Store
        </Link>
        {emptyReason === 'order_unconfirmed' ? (
          <Link href="/contact?area=store" onClick={onNavigate} className={buttonClasses('secondary')}>
            Contact URJ
          </Link>
        ) : null}
      </div>
    </div>
  );
}
