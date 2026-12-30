'use client';

import Link from 'next/link';
import { Fragment, useCallback, useEffect, useState, type FormEvent } from 'react';
import { FeedbackBanner, apiErrorMessage } from '@/components/admin/AdminDialog';
import { EmptyState, Panel, SkeletonLine, StatusPill } from '@/components/admin/AdminPrimitives';
import { ExportButton } from '@/components/admin/ExportButton';
import { StoreSubNav } from '@/components/admin/StoreSubNav';
import { Icon } from '@/components/ui/Icon';
import {
  ORDER_STAGE_OPTIONS,
  formatDateShort,
  formatDateTime,
  formatMoney,
  formatOrderStage,
  formatPaymentStatus,
  orderStageTone
} from '@/lib/admin/format';
import type { AdminOrderListItem, PaginationMeta } from '@/lib/admin/types';

const STAGE_FILTERS = [
  { value: 'all', label: 'All stages' },
  ...ORDER_STAGE_OPTIONS,
  { value: 'awaiting_payment', label: 'Awaiting payment' },
  { value: 'paid_to_process', label: 'Paid, still to process' }
];
const PAYMENT_FILTERS = ['NOT_REQUESTED', 'AWAITING_PAYMENT', 'PAID', 'REFUNDED'];
const NO_FILTERS = { q: '', stage: 'all', payment: 'all', from: '', to: '' };
const selectClass = 'rounded-sm border border-admin-line bg-white px-3 py-2 text-xs text-admin-obsidian';

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrderListItem[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, pageSize: 15, total: 0, totalPages: 1 });
  const [searchInput, setSearchInput] = useState('');
  const [filters, setFilters] = useState(NO_FILTERS);
  const [ready, setReady] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'positive' | 'negative'; text: string } | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const filtered = Object.entries(filters).some(([key, value]) => value !== NO_FILTERS[key as keyof typeof NO_FILTERS]);
  const updateFilters = (next: Partial<typeof NO_FILTERS>) => {
    setFilters((current) => ({ ...current, ...next }));
    setPage(1);
  };

  // Deep links from the dashboard and reports, e.g. ?stage=awaiting_payment.
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const initial = { ...NO_FILTERS };
    for (const key of Object.keys(NO_FILTERS) as (keyof typeof NO_FILTERS)[]) initial[key] = sp.get(key) ?? NO_FILTERS[key];
    if (!STAGE_FILTERS.some((s) => s.value === initial.stage)) initial.stage = 'all';
    if (!PAYMENT_FILTERS.includes(initial.payment)) initial.payment = 'all';
    setFilters(initial);
    setSearchInput(initial.q);
    setReady(true);
  }, []);

  const load = useCallback(async () => {
    if (!ready) return;
    setLoading(true);
    setExpanded(null);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: '15' });
      for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);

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
        setError(apiErrorMessage(body, 'Unable to load orders.'));
        return;
      }
      setOrders(body.data);
      if (body.meta) setMeta(body.meta);
    } catch {
      setError('Could not reach the administration API.');
    } finally {
      setLoading(false);
    }
  }, [filters, page, ready]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    updateFilters({ q: searchInput.trim() });
  };

  return (
    <div className="space-y-6">
      <StoreSubNav />
      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <Panel>
        <div className="flex flex-col gap-3 border-b border-admin-line px-5 py-4 2xl:flex-row 2xl:items-center 2xl:justify-between">
          <form onSubmit={handleSearch} className="flex w-full max-w-md items-center gap-2">
            <div className="relative flex-1">
              <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-admin-subtle" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                aria-label="Search orders"
                placeholder="Search reference, customer, phone, product or SKU…"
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
            <select aria-label="Filter by stage" value={filters.stage} onChange={(e) => updateFilters({ stage: e.target.value })} className={selectClass}>
              {STAGE_FILTERS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <select aria-label="Filter by payment status" value={filters.payment} onChange={(e) => updateFilters({ payment: e.target.value })} className={selectClass}>
              <option value="all">All payment statuses</option>
              {PAYMENT_FILTERS.map((p) => (
                <option key={p} value={p}>
                  {formatPaymentStatus(p)}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1.5 text-xs text-admin-muted">
              From
              <input type="date" value={filters.from} max={filters.to || undefined} onChange={(e) => updateFilters({ from: e.target.value })} className={selectClass} />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-admin-muted">
              To
              <input type="date" value={filters.to} min={filters.from || undefined} onChange={(e) => updateFilters({ to: e.target.value })} className={selectClass} />
            </label>
            {filtered ? (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  updateFilters(NO_FILTERS);
                }}
                className="font-mono text-[10px] uppercase tracking-[0.14em] text-admin-wine hover:underline"
              >
                Reset
              </button>
            ) : null}
            <ExportButton kind="orders" params={filters} onError={(text) => setFeedback({ tone: 'negative', text })} />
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
            title={filtered ? 'No matching orders' : 'No order requests yet'}
            description={
              filtered
                ? 'No orders matched your current search or filters.'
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
                  <th className="px-3 py-3 font-medium">Stage</th>
                  <th className="px-3 py-3 font-medium">Payment</th>
                  <th className="px-3 py-3 font-medium">Fulfilment</th>
                  <th className="px-3 py-3 text-right font-medium">Subtotal</th>
                  <th className="px-3 py-3 text-right font-medium">Submitted</th>
                  <th className="px-5 py-3 text-right font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-admin-line">
                {orders.map((o) => (
                  <Fragment key={o.reference}>
                  <tr className="transition-colors hover:bg-admin-linen/25">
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
                      <StatusPill label={formatOrderStage(o.stage)} tone={orderStageTone(o.stage)} />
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
                    <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono text-[11px] text-admin-muted">
                      {formatDateShort(o.createdAt)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right">
                      <button
                        type="button"
                        aria-expanded={expanded === o.reference}
                        aria-label={`${expanded === o.reference ? 'Hide' : 'Show'} details for ${o.reference}`}
                        onClick={() => setExpanded((current) => (current === o.reference ? null : o.reference))}
                        className="rounded-sm border border-admin-line p-1.5 text-admin-charcoal hover:bg-admin-linen"
                      >
                        <Icon name={expanded === o.reference ? 'chevron-up' : 'chevron-down'} className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                  {expanded === o.reference ? (
                    <tr className="bg-admin-linen/30">
                      <td colSpan={8} className="px-5 py-4">
                        <dl className="grid grid-cols-3 gap-x-6 gap-y-3 text-xs">
                          <div className="col-span-2">
                            <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-admin-muted">
                              Items ({o.itemCount} unit{o.itemCount === 1 ? '' : 's'})
                            </dt>
                            <dd className="mt-1 leading-relaxed text-admin-obsidian">{o.itemsSummary ?? 'No items recorded'}</dd>
                          </div>
                          <div>
                            <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-admin-muted">Phone</dt>
                            <dd className="mt-1 font-mono text-admin-obsidian">{o.contactPhone}</dd>
                          </div>
                          <div>
                            <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-admin-muted">Handover</dt>
                            <dd className="mt-1 text-admin-obsidian">{o.handoverAt ? formatDateTime(o.handoverAt) : 'Not recorded'}</dd>
                          </div>
                          <div>
                            <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-admin-muted">Last updated</dt>
                            <dd className="mt-1 text-admin-obsidian">{formatDateTime(o.updatedAt)}</dd>
                          </div>
                          <div>
                            <dt className="sr-only">Full order</dt>
                            <dd className="mt-1">
                              <Link href={`/admin/store/orders/${o.reference}`} className="font-medium text-admin-wine underline-offset-4 hover:underline">
                                Open full order and history
                              </Link>
                            </dd>
                          </div>
                        </dl>
                      </td>
                    </tr>
                  ) : null}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-admin-line px-5 py-3 text-xs text-admin-muted">
          <span className="font-mono text-[11px]">
            {loading ? 'Loading…' : `${meta.total} order${meta.total === 1 ? '' : 's'} · Page ${meta.page} of ${meta.totalPages}`}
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
