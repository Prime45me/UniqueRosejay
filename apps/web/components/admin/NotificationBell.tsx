'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { formatDateTime } from '@/lib/admin/format';

interface NotificationEvent {
  /** Rises with every event. */
  id: string;
  type: string;
  reference: string;
  href: string | null;
  emailFailed: boolean;
  createdAt: string;
}

interface Notifications {
  newOrders: number;
  newReservationRequests: number;
  newApartmentRequests: number;
  newEnquiries: number;
  events: NotificationEvent[];
}

const TITLES: Record<string, string> = {
  STAFF_ORDER_RECEIVED: 'New order request',
  STAFF_ORDER_PAID: 'New paid order',
  STAFF_PAYMENT_CHECK: 'Payment needs checking',
  ORDER_CANCELLED: 'Order cancelled',
  ORDER_NOT_PAID: 'Order not paid and cancelled',
  CUSTOMER_ENQUIRY_RECEIVED: 'New enquiry',
  HOTEL_RESERVATION_RECEIVED: 'New hotel request',
  HOTEL_RESERVATION_CONFIRMED: 'Hotel request confirmed',
  HOTEL_RESERVATION_DECLINED: 'Hotel request declined',
  HOTEL_RESERVATION_CANCELLED: 'Hotel request cancelled',
  APARTMENT_RESERVATION_RECEIVED: 'New apartment request',
  APARTMENT_RESERVATION_CONFIRMED: 'Apartment request confirmed',
  APARTMENT_RESERVATION_DECLINED: 'Apartment request declined',
  APARTMENT_RESERVATION_CANCELLED: 'Apartment request cancelled'
};

const REFRESH_MS = 30_000;

export function NotificationBell({ adminId }: { adminId: string }) {
  const pathname = usePathname();
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  /** Null until loaded, or when it cannot be loaded. */
  const [data, setData] = useState<Notifications | null>(null);
  /** Last event seen in this browser, and what it was when the panel opened, so new ones stay marked while it is open. */
  const [seen, setSeen] = useState(0);
  const [seenAtOpen, setSeenAtOpen] = useState(0);
  const storageKey = `urj_admin_notifications_seen_${adminId}`;

  useEffect(() => {
    const read = () => {
      try {
        setSeen(Number(window.localStorage.getItem(storageKey)) || 0);
      } catch {
        // Without storage, events count as new until the page is reloaded.
      }
    };
    read();
    // Keeps several open tabs in step.
    window.addEventListener('storage', read);
    return () => window.removeEventListener('storage', read);
  }, [storageKey]);

  const latest = useRef(0);
  const refresh = useCallback(async () => {
    latest.current += 1;
    const request = latest.current;
    const body = await fetch('/api/admin/notifications', { credentials: 'same-origin', cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null);
    if (request === latest.current) setData((current) => body?.data ?? current);
  }, []);

  useEffect(() => {
    void refresh();
    setOpen(false);
  }, [pathname, refresh]);

  // Checked regularly while the page is visible, and at once on returning to it.
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    const timer = window.setInterval(check, REFRESH_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      latest.current += 1;
    };
  }, [refresh]);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const events = data?.events ?? [];
  const newest = Number(events[0]?.id ?? 0);
  const unread = events.filter((event) => Number(event.id) > seen).length;

  // Whatever the open panel shows has been seen.
  useEffect(() => {
    if (!open || newest <= seen) return;
    setSeen(newest);
    try {
      window.localStorage.setItem(storageKey, String(newest));
    } catch {
      // Ignore storage errors
    }
  }, [open, newest, seen, storageKey]);

  const toggle = () => {
    if (!open) {
      setSeenAtOpen(seen);
      void refresh();
    }
    setOpen(!open);
  };

  const waiting = [
    { count: data?.newOrders ?? 0, label: 'Orders to review', href: '/admin/store/orders' },
    { count: data?.newReservationRequests ?? 0, label: 'New hotel requests', href: '/admin/hotels/reservations' },
    { count: data?.newApartmentRequests ?? 0, label: 'New apartment requests', href: '/admin/apartments/reservations' },
    { count: data?.newEnquiries ?? 0, label: 'New enquiries', href: '/admin/enquiries' }
  ].filter((item) => item.count > 0);

  return (
    <div ref={ref} className="sm:relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'}
        aria-expanded={open}
        className="relative flex h-9 w-9 items-center justify-center rounded-sm border border-admin-line text-admin-charcoal transition-colors hover:bg-admin-linen"
      >
        <Icon name="bell" className="h-4 w-4" />
        {unread ? (
          <span className="absolute -right-1.5 -top-1.5 min-w-[18px] rounded-full bg-admin-wine px-1 text-center font-mono text-[10px] leading-[18px] text-white" aria-hidden>
            {unread >= 20 ? '20+' : unread}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="absolute inset-x-4 top-full mt-2 max-h-[calc(100vh-6rem)] overflow-y-auto rounded-sm border border-admin-line bg-white p-4 shadow-lg sm:left-auto sm:right-0 sm:w-80">
          <h2 className="font-sans text-xs font-semibold text-admin-obsidian">Notifications</h2>
          {events.length ? (
            <ul className="mt-2 max-h-72 divide-y divide-admin-line overflow-y-auto border-y border-admin-line">
              {events.map((event) => {
                const isNew = Number(event.id) > seenAtOpen;
                const content = (
                  <>
                    <span className="flex items-center gap-2 text-xs font-medium">
                      {TITLES[event.type] ?? 'Update'}
                      {isNew ? <span className="rounded-sm bg-admin-wine px-1.5 py-0.5 text-[10px] leading-none text-white">New</span> : null}
                    </span>
                    <span className="mt-1 block text-[11px] text-admin-muted">
                      <span className="font-mono">{event.reference}</span> · {formatDateTime(event.createdAt)}
                    </span>
                    {event.emailFailed ? <span className="mt-1 block text-[11px] text-admin-wine">An email about this could not be sent.</span> : null}
                  </>
                );
                return (
                  <li key={event.id}>
                    {event.href ? (
                      <Link href={event.href} onClick={() => setOpen(false)} className="block py-2.5 text-admin-charcoal hover:text-admin-wine">
                        {content}
                      </Link>
                    ) : (
                      <div className="py-2.5 text-admin-charcoal">{content}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-admin-muted">{data ? 'No notifications yet.' : 'Could not load notifications.'}</p>
          )}
          {waiting.length ? (
            <>
              <h3 className="mt-4 text-xs font-semibold text-admin-obsidian">Waiting for an answer</h3>
              <ul className="mt-1">
                {waiting.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} onClick={() => setOpen(false)} className="flex items-center justify-between py-1.5 text-xs text-admin-charcoal hover:text-admin-wine">
                      {item.label}
                      <span className="font-mono font-medium text-admin-obsidian">{item.count}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
