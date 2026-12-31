'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { BasketEmpty } from '@/components/store/cart/BasketEmpty';
import { CartLine } from '@/components/store/cart/CartLine';
import { useCart } from '@/components/store/cart/CartProvider';
import { buttonClasses } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { NoticePanel } from '@/components/ui/Notice';
import { Kicker } from '@/components/ui/Typography';
import { formatMoney } from '@/lib/store/format';

/** The basket page. Every price, total and availability message comes from the API. */
export function BasketView() {
  const { cart, status, refresh, previousPrices } = useCart();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const items = cart?.items ?? [];
  const lineCount = useRef(items.length);

  // Prices and stock may have moved since the basket was last loaded.
  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Removing a line removes the focused button, so move focus somewhere sensible.
  useEffect(() => {
    if (items.length < lineCount.current && document.activeElement === document.body) headingRef.current?.focus();
    lineCount.current = items.length;
  }, [items.length]);

  const heading = (
    <div className="border-b border-hairline pb-6">
      <Kicker>Store</Kicker>
      <h1 ref={headingRef} tabIndex={-1} className="mt-2 text-4xl font-semibold text-ink outline-none sm:text-5xl">
        Your basket
      </h1>
      {cart?.itemCount ? (
        <p className="mt-2 text-sm text-ink-muted">
          {cart.itemCount} {cart.itemCount === 1 ? 'item' : 'items'}
        </p>
      ) : null}
    </div>
  );

  if (!cart) {
    return (
      <>
        {heading}
        {status === 'error' ? (
          <div className="py-16 text-center">
            <Icon name="alert" className="mx-auto h-6 w-6 text-status-negative" />
            <p className="mt-3 text-sm font-semibold text-ink">We couldn&rsquo;t load your basket</p>
            <button type="button" onClick={() => void refresh()} className={buttonClasses('secondary', 'mt-5')}>
              Try again
            </button>
          </div>
        ) : (
          <div className="mt-8 h-64 animate-pulse rounded-sm bg-surface" aria-busy="true" aria-label="Loading your basket" />
        )}
      </>
    );
  }

  if (items.length === 0) {
    return (
      <>
        {heading}
        <BasketEmpty className="py-20" />
      </>
    );
  }

  return (
    <>
      {heading}
      {Object.keys(previousPrices).length > 0 ? (
        <NoticePanel title="Some prices have changed" className="mt-6">
          Prices in your basket are always the current ones. The changed items are marked below.
        </NoticePanel>
      ) : null}

      <div className="mt-4 grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-12">
        <section aria-label="Basket items" className="lg:col-span-7">
          <ul className="divide-y divide-hairline border-b border-hairline">
            {items.map((item) => (
              <CartLine key={item.id} item={item} />
            ))}
          </ul>
        </section>

        <aside
          aria-labelledby="basket-summary"
          className="rounded-sm border border-hairline bg-surface-elevated p-6 sm:p-8 lg:sticky lg:top-24 lg:col-span-5 lg:mt-5"
        >
          <h2 id="basket-summary" className="text-2xl font-semibold text-ink">
            Summary
          </h2>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between gap-4 font-semibold">
              <dt className="text-ink">Subtotal</dt>
              <dd className="font-mono tabular-nums text-ink">{formatMoney(cart.subtotal)}</dd>
            </div>
            <div className="flex justify-between gap-4 text-xs">
              <dt className="text-ink-muted">Delivery or collection, taxes</dt>
              <dd className="text-right text-ink-muted">Shown at checkout</dd>
            </div>
          </dl>

          {cart.canCheckout ? (
            <Link href="/store/checkout" className={buttonClasses('primary', 'mt-6 w-full')}>
              Proceed to checkout
            </Link>
          ) : (
            <>
              <p role="alert" className="mt-5 flex items-start gap-1.5 text-xs text-status-negative">
                <Icon name="alert" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {cart.orderingEnabled
                  ? 'Resolve the highlighted items before checking out.'
                  : 'Online ordering is closed at the moment. Please send an enquiry about these items.'}
              </p>
              {cart.orderingEnabled ? (
                <button type="button" disabled className={buttonClasses('primary', 'mt-4 w-full cursor-not-allowed opacity-40')}>
                  Proceed to checkout
                </button>
              ) : (
                <Link href="/contact?area=store" className={buttonClasses('primary', 'mt-4 w-full')}>
                  Send an enquiry
                </Link>
              )}
            </>
          )}
          <Link href="/store" className={buttonClasses('secondary', 'mt-2 w-full')}>
            Continue shopping
          </Link>
          <p className="mt-4 text-center text-caption text-ink-subtle">Delivery, tax and payment details are shown at checkout.</p>
        </aside>
      </div>
    </>
  );
}
