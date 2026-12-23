'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { EmptyState, Panel, SkeletonLine } from '@/components/admin/AdminPrimitives';
import { apiErrorMessage } from '@/components/admin/AdminDialog';
import { formatDateTime, formatStockReason } from '@/lib/admin/format';
import type { AdminStockAdjustment, OffsetMeta } from '@/lib/admin/types';

const PAGE_SIZE = 15;
const REASONS = ['restock', 'manual_correction', 'damaged', 'returned', 'order_cancelled', 'other'] as const;

const inputClass =
  'w-full min-w-0 rounded-sm border border-admin-line bg-white px-3 py-2 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-obsidian/20';

/** Inventory ledger with search, reason/actor/date filters and pagination. Reads real history only. */
export function StockHistoryPanel({ refreshKey, productId }: { refreshKey: number; productId?: string }) {
  const [items, setItems] = useState<AdminStockAdjustment[]>([]);
  const [meta, setMeta] = useState<OffsetMeta>({ total: 0, limit: PAGE_SIZE, offset: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [actorInput, setActorInput] = useState('');
  const [filters, setFilters] = useState({ q: '', actor: '', reason: '', from: '', to: '' });
  const [offset, setOffset] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
    if (productId) params.set('productId', productId);
    for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
    try {
      const res = await fetch(`/api/admin/store/inventory/adjustments?${params.toString()}`, { credentials: 'same-origin', cache: 'no-store' });
      const body = (await res.json().catch(() => null)) as { data?: AdminStockAdjustment[]; meta?: OffsetMeta } | null;
      if (!res.ok || !body?.data) {
        setError(apiErrorMessage(body, 'Unable to load stock history.'));
        return;
      }
      setItems(body.data);
      if (body.meta) setMeta(body.meta);
    } catch {
      setError('Could not reach the administration API.');
    } finally {
      setLoading(false);
    }
  }, [filters, offset, productId]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const applyFilters = (next: Partial<typeof filters>) => {
    setOffset(0);
    setFilters((f) => ({ ...f, ...next }));
  };
  const hasFilters = Object.values(filters).some(Boolean);
  const page = Math.floor(meta.offset / PAGE_SIZE) + 1;
  const totalPages = Math.max(1, Math.ceil(meta.total / PAGE_SIZE));

  return (
    <Panel kicker="Inventory Ledger" title="Stock adjustment history">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          applyFilters({ q: searchInput.trim(), actor: actorInput.trim() });
        }}
        className="grid gap-2 border-b border-admin-line px-5 py-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-[1.4fr_1fr_1fr_auto_auto_auto]"
        aria-label="Filter stock history"
      >
        <input
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="SKU, product or note…"
          aria-label="Search stock history"
          className={inputClass}
        />
        <input
          type="search"
          value={actorInput}
          onChange={(e) => setActorInput(e.target.value)}
          placeholder="Administrator email…"
          aria-label="Filter by administrator"
          className={inputClass}
        />
        <select
          aria-label="Filter by reason"
          value={filters.reason}
          onChange={(e) => applyFilters({ reason: e.target.value })}
          className={inputClass}
        >
          <option value="">All reasons</option>
          {REASONS.map((r) => (
            <option key={r} value={r}>
              {formatStockReason(r)}
            </option>
          ))}
        </select>
        <input
          type="date"
          aria-label="From date"
          value={filters.from}
          max={filters.to || undefined}
          onChange={(e) => applyFilters({ from: e.target.value })}
          className={inputClass}
        />
        <input
          type="date"
          aria-label="To date"
          value={filters.to}
          min={filters.from || undefined}
          onChange={(e) => applyFilters({ to: e.target.value })}
          className={inputClass}
        />
        <div className="flex gap-2">
          <button type="submit" className="flex-1 rounded-sm border border-admin-line bg-admin-linen/70 px-3 py-2 text-xs font-medium text-admin-obsidian hover:bg-admin-linen">
            Apply
          </button>
          {hasFilters ? (
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                setActorInput('');
                setOffset(0);
                setFilters({ q: '', actor: '', reason: '', from: '', to: '' });
              }}
              className="rounded-sm px-2 py-2 text-xs font-medium text-admin-muted hover:text-admin-obsidian"
            >
              Clear
            </button>
          ) : null}
        </div>
      </form>

      {loading ? (
        <div className="space-y-3 p-5" aria-busy="true" aria-label="Loading stock history">
          <SkeletonLine className="h-9" />
          <SkeletonLine className="h-9" />
          <SkeletonLine className="h-9" />
        </div>
      ) : error ? (
        <EmptyState icon="alert" title="History unavailable" description={error} />
      ) : items.length === 0 ? (
        <EmptyState
          icon="clock"
          title={hasFilters ? 'No adjustments match these filters' : 'No adjustments recorded yet'}
          description={
            hasFilters
              ? 'Try widening the date range or clearing a filter.'
              : 'Every manual stock adjustment and cancellation restock is recorded here with before and after quantities.'
          }
        />
      ) : (
        <>
          {/* Mobile: stacked cards */}
          <ul className="divide-y divide-admin-line md:hidden">
            {items.map((adj) => (
              <li key={adj.id} className="px-5 py-3 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-mono font-medium text-admin-obsidian">{adj.sku}</p>
                    <p className="truncate text-[11px] text-admin-muted">{adj.productName}</p>
                  </div>
                  <span className={`font-mono font-medium tabular-nums ${adj.delta >= 0 ? 'text-emerald-800' : 'text-admin-wine'}`}>
                    {adj.delta >= 0 ? `+${adj.delta}` : adj.delta}
                  </span>
                </div>
                <p className="mt-1 text-admin-charcoal">
                  {formatStockReason(adj.reason)} · {adj.previousQuantity} → {adj.newQuantity}
                </p>
                {adj.note ? <p className="text-[11px] text-admin-subtle">{adj.note}</p> : null}
                <p className="mt-1 font-mono text-[10px] text-admin-muted">
                  {adj.actorLabel} · {formatDateTime(adj.createdAt)}
                </p>
              </li>
            ))}
          </ul>
          {/* Desktop: table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs">
              <caption className="sr-only">Stock adjustment history</caption>
              <thead>
                <tr className="border-b border-admin-line bg-admin-linen/45 font-mono text-[10px] uppercase tracking-[0.15em] text-admin-muted">
                  <th scope="col" className="px-5 py-3 font-medium">SKU / Product</th>
                  <th scope="col" className="px-3 py-3 font-medium">Reason</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">Change</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">Before → After</th>
                  <th scope="col" className="px-3 py-3 font-medium">Administrator</th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-admin-line">
                {items.map((adj) => (
                  <tr key={adj.id} className="hover:bg-admin-linen/25">
                    <td className="px-5 py-3">
                      <p className="font-mono font-medium text-admin-obsidian">{adj.sku}</p>
                      <Link href={`/admin/store/products/${adj.productId}`} className="text-[11px] text-admin-muted hover:text-admin-wine">
                        {adj.productName}
                      </Link>
                    </td>
                    <td className="px-3 py-3">
                      <p className="text-admin-charcoal">{formatStockReason(adj.reason)}</p>
                      {adj.orderReference ? (
                        <Link href={`/admin/store/orders/${adj.orderReference}`} className="font-mono text-[11px] text-admin-wine hover:underline">
                          {adj.orderReference}
                        </Link>
                      ) : null}
                      {adj.note ? <p className="text-[11px] text-admin-subtle">{adj.note}</p> : null}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-mono font-medium tabular-nums">
                      <span className={adj.delta >= 0 ? 'text-emerald-800' : 'text-admin-wine'}>{adj.delta >= 0 ? `+${adj.delta}` : adj.delta}</span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums text-admin-charcoal">
                      {adj.previousQuantity} → {adj.newQuantity}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 font-mono text-[11px] text-admin-muted">{adj.actorLabel}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-right font-mono text-[11px] text-admin-muted">{formatDateTime(adj.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-admin-line px-5 py-3 text-xs text-admin-muted">
        <span className="font-mono text-[11px]" aria-live="polite">
          {meta.total} adjustment{meta.total === 1 ? '' : 's'} · Page {page} of {totalPages}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={meta.offset <= 0 || loading}
            onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
            className="rounded-sm border border-admin-line px-3 py-1 text-xs font-medium text-admin-obsidian hover:bg-admin-linen disabled:opacity-40"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() => setOffset((o) => o + PAGE_SIZE)}
            className="rounded-sm border border-admin-line px-3 py-1 text-xs font-medium text-admin-obsidian hover:bg-admin-linen disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>
    </Panel>
  );
}
