'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import { CartRequestError, useCart } from '@/components/store/cart/CartProvider';
import { StockLabel } from '@/components/store/StockLabel';
import { buttonClasses, ButtonLink } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { formatMoney } from '@/lib/store/format';
import type { OptionDefinition, ProductVariant } from '@/lib/store/types';

/**
 * Category-aware option picker. Each option (size, colour, shade, length, finish…) comes from the
 * product's own option definitions, so clothing, wigs and appliances each show only what applies.
 * The exact variant is resolved from the selections; its price and availability come from the API.
 *
 * Add to basket and Buy now use the same cart request and server rules. Add to basket adds to what is there
 * and opens the basket. Buy now makes sure the chosen quantity is there and opens checkout, so repeating it
 * never adds the item twice; anything already in the basket stays.
 */
export function PurchasePanel({
  options,
  variants,
  productName,
  productSlug,
  isDemo,
  orderingEnabled
}: {
  options: OptionDefinition[];
  variants: ProductVariant[];
  productName: string;
  productSlug: string;
  isDemo: boolean;
  /** False while online ordering is closed: the panel then offers an enquiry instead of the basket. */
  orderingEnabled: boolean;
}) {
  const { addItem } = useCart();
  const router = useRouter();
  const initial = variants.find((variant) => variant.stockStatus !== 'out_of_stock') ?? variants[0];
  const [selected, setSelected] = useState<Record<string, string>>(initial?.optionValues ?? {});
  const [quantity, setQuantity] = useState(1);
  const [state, setState] = useState<{ kind: 'idle' | 'adding' | 'buying' | 'error'; message?: string }>({ kind: 'idle' });
  /** Set at once, unlike state, so a double click cannot send two requests. */
  const sending = useRef(false);

  const variant = useMemo(
    () => variants.find((candidate) => options.every((option) => candidate.optionValues[option.key] === selected[option.key])),
    [variants, options, selected]
  );

  /** A value is selectable if some in-stock variant has it, given the other current selections. */
  const availability = (key: string, value: string) => {
    const matches = variants.filter(
      (candidate) =>
        candidate.optionValues[key] === value &&
        options.every(
          (option) => option.key === key || !selected[option.key] || candidate.optionValues[option.key] === selected[option.key]
        )
    );
    if (matches.length === 0) return 'none';
    return matches.some((candidate) => candidate.stockStatus !== 'out_of_stock') ? 'available' : 'sold_out';
  };

  const choose = (key: string, value: string) => {
    setSelected((current) => ({ ...current, [key]: value }));
    setQuantity(1);
    setState({ kind: 'idle' });
  };

  const maxQuantity = variant?.maxQuantity ?? 0;
  const purchasable = Boolean(variant && variant.stockStatus !== 'out_of_stock' && maxQuantity > 0);

  const busy = state.kind === 'adding' || state.kind === 'buying';

  const purchase = async (buyNow: boolean) => {
    if (!variant || !purchasable || sending.current) return;
    sending.current = true;
    setState({ kind: buyNow ? 'buying' : 'adding' });
    try {
      await addItem(variant.id, quantity, buyNow ? 'ensure' : 'add');
      // The buttons stay busy until the next page replaces this one.
      router.push(buyNow ? '/store/checkout' : '/store/basket');
    } catch (error) {
      sending.current = false;
      setState({
        kind: 'error',
        message: error instanceof CartRequestError ? error.message : `${productName} could not be added to your basket. Please try again.`
      });
    }
  };

  return (
    <div>
      <div className="flex items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <p className="font-mono text-2xl font-medium tabular-nums text-ink" aria-live="polite">
            {variant ? formatMoney(variant.price) : '—'}
          </p>
          <p className={`mt-1 text-caption ${isDemo ? 'text-status-pending' : 'text-ink-subtle'}`}>
            {isDemo ? 'Demonstration product, not for sale · ' : ''}
            {orderingEnabled ? 'Delivery, collection and taxes confirmed after review' : 'Price and availability confirmed on enquiry'}
          </p>
        </div>
        {variant ? <StockLabel status={variant.stockStatus} /> : null}
      </div>

      {options.map((option) => (
        <fieldset key={option.key} className="mt-6">
          <legend className="mb-2.5 flex w-full items-center justify-between text-xs font-semibold uppercase tracking-wider text-ink">
            <span>{option.label}</span>
            <span className="font-sans text-xs font-normal normal-case tracking-normal text-ink-muted">{selected[option.key]}</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {option.values.map((value) => {
              const status = availability(option.key, value.value);
              const isSelected = selected[option.key] === value.value;
              return (
                <button
                  key={value.value}
                  type="button"
                  aria-pressed={isSelected}
                  disabled={status === 'none' || busy}
                  onClick={() => choose(option.key, value.value)}
                  className={`relative inline-flex min-h-[40px] items-center gap-2 rounded-sm border px-3.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${
                    isSelected ? 'border-ink bg-ink text-canvas' : 'border-hairline bg-surface-elevated text-ink hover:border-ink'
                  } ${status === 'sold_out' ? 'line-through decoration-ink-subtle' : ''}`}
                >
                  {option.display === 'swatch' && value.hex ? (
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/20"
                      style={{ backgroundColor: value.hex }}
                      aria-hidden
                    />
                  ) : null}
                  {value.value}
                  {status === 'sold_out' ? <span className="sr-only"> (sold out)</span> : null}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}

      {!orderingEnabled ? (
        <div className="mt-7 border-t border-hairline pt-6">
          <ButtonLink href={`/contact?product=${productSlug}`} arrow className="w-full">
            Enquire about this product
          </ButtonLink>
          <p className="mt-3 text-xs leading-relaxed text-ink-muted">
            This product is sold by enquiry. Tell us which option you would like and we will reply with details.
          </p>
        </div>
      ) : (
        <div className="mt-7 border-t border-hairline pt-6">
          <div className="flex items-center gap-4">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink">Quantity</span>
            <div className="inline-flex items-center rounded-sm border border-hairline bg-canvas" role="group" aria-label="Quantity">
              <button
                type="button"
                aria-label="Decrease quantity"
                disabled={busy || quantity <= 1}
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="inline-flex h-11 w-10 items-center justify-center text-ink-muted hover:text-ink disabled:opacity-40"
              >
                <Icon name="minus" className="h-3.5 w-3.5" />
              </button>
              <span className="w-9 text-center font-mono text-sm tabular-nums text-ink" aria-live="polite">
                {quantity}
              </span>
              <button
                type="button"
                aria-label="Increase quantity"
                disabled={busy || !purchasable || quantity >= maxQuantity}
                onClick={() => setQuantity((q) => Math.min(maxQuantity, q + 1))}
                className="inline-flex h-11 w-10 items-center justify-center text-ink-muted hover:text-ink disabled:opacity-40"
              >
                <Icon name="plus" className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          {purchasable ? (
            <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2" aria-busy={busy}>
              <button
                type="button"
                onClick={() => void purchase(false)}
                disabled={busy}
                className={buttonClasses('outline', 'w-full disabled:cursor-not-allowed disabled:opacity-40')}
              >
                <Icon name="bag" className="h-4 w-4" />
                {state.kind === 'adding' ? 'Adding…' : 'Add to basket'}
              </button>
              <button
                type="button"
                onClick={() => void purchase(true)}
                disabled={busy}
                className={buttonClasses('primary', 'w-full disabled:cursor-not-allowed disabled:opacity-40')}
              >
                {state.kind === 'buying' ? 'Opening checkout…' : 'Buy now'}
              </button>
            </div>
          ) : (
            <button type="button" disabled className={buttonClasses('primary', 'mt-5 w-full cursor-not-allowed opacity-40')}>
              {variant ? 'Out of stock' : 'This combination is not available'}
            </button>
          )}
          <p className="mt-3 text-caption text-ink-subtle">Checkout sends an order request. No payment is taken on this website.</p>
        </div>
      )}

      {variant && variant.stockStatus === 'low_stock' ? (
        <p className="mt-3 text-xs text-status-pending">Only a few left in this option.</p>
      ) : null}
      {state.kind === 'error' ? (
        <p role="alert" className="mt-3 flex items-start gap-1.5 text-xs text-status-negative">
          <Icon name="alert" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {state.message}
        </p>
      ) : null}
      {variant ? <p className="mt-4 font-mono text-caption text-ink-subtle">Ref {variant.sku}</p> : null}
    </div>
  );
}
