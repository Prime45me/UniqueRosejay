'use client';

import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FRONTEND_ONLY } from '@/lib/deployment';
import type { ApiErrorBody, Cart, Money } from '@/lib/store/types';

/*
 * Client cart state. The server is authoritative: every mutation returns the full recomputed cart
 * (prices, totals, stock issues), which replaces local state. Nothing is priced in the browser.
 */

export class CartRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly details?: unknown
  ) {
    super(message);
  }
}

async function request(method: string, path: string, body?: unknown): Promise<Cart> {
  let response: Response;
  try {
    response = await fetch(`/api/store${path}`, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new CartRequestError(0, 'We could not reach the Store. Check your connection and try again.');
  }
  const json = (await response.json().catch(() => null)) as ({ data: Cart } & Partial<ApiErrorBody>) | null;
  if (!response.ok || !json?.data) {
    throw new CartRequestError(response.status, json?.error?.message ?? 'Something went wrong. Please try again.', json?.error?.details);
  }
  return json.data;
}

/*
 * Two small browser-side notes, used only to explain changes to the customer. Neither is sent to the API.
 *  - SEEN_KEY: the unit price last shown for each basket option, so a later change can be pointed out, and
 *    a basket that expired on the server is not mistaken for one that was never filled.
 *  - PENDING_KEY: an order request was sent and no answer came back.
 */
const SEEN_KEY = 'urj_basket_seen';
const PENDING_KEY = 'urj_order_pending';
type SeenPrices = Record<string, Money>;

function readNote(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeNote(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Storage can be blocked; the basket works without these notes.
  }
}

function readSeen(): SeenPrices {
  try {
    const value = JSON.parse(readNote(SEEN_KEY) ?? '{}') as SeenPrices | null;
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

const samePrice = (a: Money, b: Money) => a.amount === b.amount && a.currency === b.currency;
const showsBasket = (pathname: string) => pathname === '/store/basket' || pathname === '/store/checkout';

/** Why the basket is empty when the customer may expect items in it. */
export type EmptyReason = 'expired' | 'order_unconfirmed' | null;

interface CartContextValue {
  cart: Cart | null;
  status: 'loading' | 'ready' | 'error';
  isOpen: boolean;
  open: () => void;
  close: () => void;
  refresh: () => Promise<void>;
  /** `add` adds to what is already in the basket; `ensure` makes sure at least `quantity` is there (Buy Now). */
  addItem: (variantId: string, quantity: number, mode?: 'add' | 'ensure') => Promise<Cart>;
  updateItem: (itemId: string, change: { quantity?: number; variantId?: string }) => Promise<Cart>;
  removeItem: (itemId: string) => Promise<Cart>;
  /** Price last shown to the customer, by variant id, for items whose price has changed since. */
  previousPrices: SeenPrices;
  emptyReason: EmptyReason;
  /** Call before sending an order request, and again with its outcome. */
  orderSent: () => void;
  orderAnswered: (placed: boolean) => void;
  /** Last announcement for the polite live region (screen readers). */
  announcement: string;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [status, setStatus] = useState<CartContextValue['status']>(FRONTEND_ONLY ? 'error' : 'loading');
  const [isOpen, setIsOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [previousPrices, setPreviousPrices] = useState<SeenPrices>({});
  const [emptyReason, setEmptyReason] = useState<EmptyReason>(null);
  const mounted = useRef(true);
  const latest = useRef<Cart | null>(null);
  /** Counts applied changes, so a slower read that started earlier cannot overwrite a newer basket. */
  const changes = useRef(0);
  const pathname = usePathname();

  const show = useCallback((next: Cart, fromChange: boolean) => {
    const seen = readSeen();
    const known: SeenPrices = {};
    const previous: SeenPrices = {};
    for (const item of next.items) {
      const before = seen[item.variant.id];
      known[item.variant.id] = before ?? item.unitPrice;
      if (before && !samePrice(before, item.unitPrice)) previous[item.variant.id] = before;
    }
    if (next.items.length > 0) {
      writeNote(SEEN_KEY, JSON.stringify(known));
      writeNote(PENDING_KEY, null);
      setEmptyReason(null);
    } else if (fromChange) {
      writeNote(SEEN_KEY, null); // the customer emptied it
      setEmptyReason(null);
    } else {
      setEmptyReason(Object.keys(seen).length === 0 ? null : readNote(PENDING_KEY) ? 'order_unconfirmed' : 'expired');
    }
    latest.current = next;
    setPreviousPrices(previous);
    setCart(next);
    setStatus('ready');
  }, []);

  // Once the customer leaves the basket or checkout they have seen the current prices.
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    if (showsBasket(lastPath.current) && latest.current?.items.length) {
      writeNote(SEEN_KEY, JSON.stringify(Object.fromEntries(latest.current.items.map((item) => [item.variant.id, item.unitPrice]))));
      setPreviousPrices({});
    }
    lastPath.current = pathname;
  }, [pathname]);

  const refresh = useCallback(async () => {
    if (FRONTEND_ONLY) return;
    const startedAt = changes.current;
    try {
      const next = await request('GET', '/cart');
      if (mounted.current && startedAt === changes.current) show(next, false);
    } catch {
      if (mounted.current) setStatus('error');
    }
  }, [show]);

  useEffect(() => {
    mounted.current = true;
    void refresh();
    return () => {
      mounted.current = false;
    };
  }, [refresh]);

  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);

  const change = useCallback(
    async (method: string, path: string, body: unknown, message: string) => {
      try {
        const next = await request(method, path, body);
        changes.current += 1;
        show(next, true);
        setAnnouncement(message);
        return next;
      } catch (error) {
        // The basket no longer matches what is on screen (stock moved, or it was changed in another tab).
        if (error instanceof CartRequestError && (error.status === 404 || error.status === 409)) void refresh();
        throw error;
      }
    },
    [refresh, show]
  );

  const orderSent = useCallback(() => writeNote(PENDING_KEY, '1'), []);
  const orderAnswered = useCallback((placed: boolean) => {
    writeNote(PENDING_KEY, null);
    if (placed) writeNote(SEEN_KEY, null);
  }, []);

  const value = useMemo<CartContextValue>(
    () => ({
      cart,
      status,
      isOpen,
      announcement,
      open,
      close,
      refresh,
      previousPrices,
      emptyReason,
      orderSent,
      orderAnswered,
      addItem: (variantId, quantity, mode = 'add') => change('POST', '/cart/items', { variantId, quantity, mode }, 'Added to your basket'),
      updateItem: (itemId, update) => change('PATCH', `/cart/items/${itemId}`, update, 'Basket updated'),
      removeItem: (itemId) => change('DELETE', `/cart/items/${itemId}`, undefined, 'Item removed from your basket')
    }),
    [cart, status, isOpen, announcement, open, close, refresh, previousPrices, emptyReason, orderSent, orderAnswered, change]
  );

  return (
    <CartContext.Provider value={value}>
      {children}
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used inside <CartProvider>');
  return context;
}
