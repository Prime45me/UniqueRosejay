'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { EmptyState, Panel, SkeletonLine, StatusPill } from '@/components/admin/AdminPrimitives';
import { StoreSubNav } from '@/components/admin/StoreSubNav';
import { Icon } from '@/components/ui/Icon';
import { formatDateShort, formatMoney, formatOrderStatus, formatPaymentStatus } from '@/lib/admin/format';
import type { AdminOrderListItem, OrderStatus, PaginationMeta } from '@/lib/admin/types';

function orderTone(status: OrderStatus): 'pending' | 'positive' | 'negative' {
  if (status === 'PENDING_REVIEW') return 'pending';
  if (status === 'CANCELLED') return 'negative';
  return 'positive';
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrderListItem[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, pageSize: 15, total: 0, totalPages: 1 });
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'all' | OrderStatus>('all');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        status,
        page: String(page),
        pageSize: '15'
      });
      if (q) params.set('q', q);

      const res = await fetch(`/api/admin/store/orders?${params.toString()}`, {
        credentials: 'same-origin',
        cache: 'no-store'
      });
      const body = (await res.json().catch(() => null)) as {
        data?: AdminOrderListItem[];
        meta?: PaginationMeta;
        error?: { message?: string };
      } | null;
      if (!res.ok || !body?.data) {
        setError(body?.error?.message ?? 'Unable to load orders.');
        return;
      }
      setOrders(body.data);
      if (body.meta) setMeta(body.meta);
    } catch {
      setError('Could not reach the administration API.');
    } finally {
      setLoading(false);
    }
  }, [page, q, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    setPage(1);
    setQ(searchInput.trim());
  };

  return (
    <div className="space-y-6">
      <StoreSubNav />

      <Panel>
        <div className="flex flex-col gap-3 border-b border-admin-line px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <form onSubmit={handleSearch} className="flex w-full max-w-md items-center gap-2">
            <div className="relative flex-1">
              <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-admin-subtle" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search reference, customer name, or email…"
                className="w-full rounded-sm border border-admin-line bg-white py-2 pl-9 pr-3 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-sm border border-admin-line bg-admin-linen/70 px-3 py-2 text-xs font-medium text-admin-obsidian hover:bg-admin-linen"
            >
              Search
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by order status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as 'all' | OrderStatus);
                setPage(1);
              }}
              className="rounded-sm border border-admin-line bg-white px-3 py-2 text-xs text-admin-obsidian"
            >
              <option value="all">All statuses</option>
              <option value="PENDING_REVIEW">Pending review</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="FULFILLED">Fulfilled</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
            {(q || status !== 'all') ? (
              <button
                type="button"
                onClick={() => {
                  setQ('');
                  setSearchInput('');
                  setStatus('all');
                  setPage(1);
                }}
                className="font-mono text-[10px] uppercase tracking-[0.14em] text-admin-wine hover:underline"
              >
                Reset
              </button>
            ) : null}
          </div>
        </div>

        {loading ? (
          <div className="space-y-3 p-5">
            <SkeletonLine className="h-12" />
            <SkeletonLine className="h-12" />
          </div>
        ) : error ? (
          <EmptyState icon="alert" title="Orders unavailable" description={error} />
        ) : orders.length === 0 ? (
          <EmptyState
            icon="clock"
            title={q || status !== 'all' ? 'No matching orders' : 'No order requests yet'}
            description={
              q || status !== 'all'
                ? 'No orders matched your current search or status filter.'
                : 'Order requests submitted through the public Store checkout will appear here for review.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-admin-line bg-admin-linen/45 font-mono text-[10px] uppercase tracking-[0.15em] text-admin-muted">
                  <th className="px-5 py-3 font-medium">Reference</th>
                  <th className="px-3 py-3 font-medium">Customer</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3 font-medium">Payment</th>
                  <th className="px-3 py-3 font-medium">Fulfilment</th>
                  <th className="px-3 py-3 text-right font-medium">Subtotal</th>
                  <th className="px-5 py-3 text-right font-medium">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-admin-line">
                {orders.map((o) => (
                  <tr key={o.reference} className="transition-colors hover:bg-admin-linen/25">
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <Link
                        href={`/admin/store/orders/${o.reference}`}
                        className="font-mono font-medium text-admin-obsidian hover:text-admin-wine"
                      >
                        {o.reference}
                      </Link>
                      {o.containsDemoItems ? (
                        <span className="ml-1.5 rounded-sm bg-admin-beige/55 px-1.5 py-0.5 font-mono text-[9px] uppercase text-admin-charcoal">
                          Demo
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-3.5">
                      <p className="font-medium text-admin-obsidian">{o.contactName}</p>
                      <p className="font-mono text-[11px] text-admin-muted">{o.contactEmail}</p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5">
                      <StatusPill label={formatOrderStatus(o.status)} tone={orderTone(o.status)} />
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-admin-muted">
                      {formatPaymentStatus(o.paymentStatus)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-admin-charcoal">
                      {o.fulfilmentLabel}
                      {o.countryCode ? ` · ${o.countryCode}` : ''}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono tabular-nums text-admin-obsidian">
                      {formatMoney(o.itemsSubtotal, o.currency)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right font-mono text-[11px] text-admin-muted">
                      {formatDateShort(o.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-admin-line px-5 py-3 text-xs text-admin-muted">
          <span className="font-mono text-[11px]">
            {meta.total} order{meta.total === 1 ? '' : 's'} · Page {meta.page} of {meta.totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={meta.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-sm border border-admin-line px-3 py-1 text-xs font-medium text-admin-obsidian hover:bg-admin-linen disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={meta.page >= meta.totalPages}
              onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
              className="rounded-sm border border-admin-line px-3 py-1 text-xs font-medium text-admin-obsidian hover:bg-admin-linen disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </Panel>
    </div>
  );
}
