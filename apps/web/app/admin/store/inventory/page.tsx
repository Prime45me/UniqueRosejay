'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ExportButton } from '@/components/admin/ExportButton';
import { AdminDialog, FeedbackBanner, apiErrorMessage } from '@/components/admin/AdminDialog';
import { EmptyState, Panel, SkeletonLine, StatusPill } from '@/components/admin/AdminPrimitives';
import { StockHistoryPanel } from '@/components/admin/StockHistoryPanel';
import { useAdmin } from '@/components/admin/AdminProvider';
import { StoreSubNav } from '@/components/admin/StoreSubNav';
import { Icon } from '@/components/ui/Icon';
import { formatMoney, formatOptionValues } from '@/lib/admin/format';
import type { AdminCategoryOption, AdminInventoryItem, PaginationMeta } from '@/lib/admin/types';

function newRequestId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  // RFC 4122 v4 fallback for older browsers.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function stockTone(status: AdminInventoryItem['stockStatus']): 'positive' | 'pending' | 'negative' {
  if (status === 'out_of_stock') return 'negative';
  if (status === 'low_stock') return 'pending';
  return 'positive';
}

function stockLabel(status: AdminInventoryItem['stockStatus']): string {
  if (status === 'out_of_stock') return 'Out of stock';
  if (status === 'low_stock') return 'Low stock';
  return 'In stock';
}

export default function AdminInventoryPage() {
  const { hasPermission } = useAdmin();
  const canManage = hasPermission('store:manage');

  const [categories, setCategories] = useState<AdminCategoryOption[]>([]);
  const [items, setItems] = useState<AdminInventoryItem[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, pageSize: 20, total: 0, totalPages: 1 });
  const [historyKey, setHistoryKey] = useState(0);

  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'in_stock' | 'low_stock' | 'out_of_stock'>('all');
  const [variantFilter, setVariantFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [page, setPage] = useState(1);
  const [ready, setReady] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'positive' | 'negative'; text: string } | null>(null);

  // Adjustment modal
  const [target, setTarget] = useState<AdminInventoryItem | null>(null);
  const [mode, setMode] = useState<'delta' | 'set'>('delta');
  const [valueInput, setValueInput] = useState('');
  const [reason, setReason] = useState('restock');
  const [note, setNote] = useState('');
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [adjusting, setAdjusting] = useState(false);
  // One id per opened dialog: retries of the same submission are applied at most once by the API.
  const [requestId, setRequestId] = useState('');

  useEffect(() => {
    // Deep links from product pages, the dashboard and reports, e.g. ?stockStatus=low_stock&variantStatus=active.
    const sp = new URLSearchParams(window.location.search);
    const initialQ = sp.get('q') ?? '';
    setSearchInput(initialQ);
    setQ(initialQ);
    const stock = sp.get('stockStatus');
    if (stock === 'in_stock' || stock === 'low_stock' || stock === 'out_of_stock') setStockFilter(stock);
    const variant = sp.get('variantStatus');
    if (variant === 'active' || variant === 'inactive') setVariantFilter(variant);
    setReady(true);
    fetch('/api/admin/store/categories', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => r.json())
      .then((body: { data?: AdminCategoryOption[] }) => {
        if (body.data) setCategories(body.data);
      })
      .catch(() => undefined);
  }, []);

  const load = useCallback(async () => {
    if (!ready) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        stockStatus: stockFilter,
        variantStatus: variantFilter,
        page: String(page),
        pageSize: '20'
      });
      if (q) params.set('q', q);
      if (category) params.set('category', category);

      const invRes = await fetch(`/api/admin/store/inventory?${params.toString()}`, { credentials: 'same-origin', cache: 'no-store' });

      const invBody = (await invRes.json().catch(() => null)) as {
        data?: AdminInventoryItem[];
        meta?: PaginationMeta;
        error?: { message?: string };
      } | null;

      if (!invRes.ok || !invBody?.data) {
        setError(invBody?.error?.message ?? 'Unable to load inventory.');
        return;
      }
      setItems(invBody.data);
      if (invBody.meta) setMeta(invBody.meta);
    } catch {
      setError('Could not reach the administration API.');
    } finally {
      setLoading(false);
    }
  }, [category, page, q, ready, stockFilter, variantFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const openAdjust = (item: AdminInventoryItem) => {
    setTarget(item);
    setMode('delta');
    setValueInput('');
    setReason('restock');
    setNote('');
    setAdjustError(null);
    setRequestId(newRequestId());
  };

  const parsedValue = Number.parseInt(valueInput, 10);
  const previewQty =
    target && Number.isFinite(parsedValue)
      ? mode === 'set'
        ? parsedValue
        : target.stockQuantity + parsedValue
      : null;

  const handleAdjust = async (e: FormEvent) => {
    e.preventDefault();
    if (!target) return;
    setAdjustError(null);
    if (!Number.isInteger(parsedValue)) {
      setAdjustError('Enter a whole integer quantity.');
      return;
    }
    if (previewQty !== null && previewQty < 0) {
      setAdjustError(`Stock cannot be negative (resulting quantity would be ${previewQty}).`);
      return;
    }

    setAdjusting(true);
    try {
      const res = await fetch('/api/admin/store/inventory/adjust', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          variantId: target.variantId,
          mode,
          value: parsedValue,
          reason,
          note: note.trim() || undefined,
          requestId
        })
      });
      const body = (await res.json().catch(() => null)) as {
        data?: { sku: string; previousQuantity: number; newQuantity: number; replayed?: boolean };
        error?: { message?: string };
      } | null;
      if (!res.ok) {
        setAdjustError(apiErrorMessage(body, 'Stock adjustment failed.'));
        return;
      }
      setTarget(null);
      setFeedback({
        tone: 'positive',
        text: body?.data?.replayed
          ? `This adjustment was already recorded (${body.data.sku}: ${body.data.previousQuantity} → ${body.data.newQuantity}). It was not applied twice.`
          : `Adjusted ${body?.data?.sku}: ${body?.data?.previousQuantity} → ${body?.data?.newQuantity} units.`
      });
      setHistoryKey((k) => k + 1);
      await load();
    } catch {
      setAdjustError('Could not reach the administration API. Your adjustment may not have been saved — submitting again is safe and will not double-count.');
    } finally {
      setAdjusting(false);
    }
  };

  return (
    <div className="space-y-6">
      <StoreSubNav />

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <Panel>
        <div className="flex flex-col gap-3 border-b border-admin-line px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setQ(searchInput.trim());
            }}
            className="flex w-full max-w-md items-center gap-2"
          >
            <div className="relative flex-1">
              <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-admin-subtle" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                aria-label="Search inventory"
                placeholder="Search SKU or product name…"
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
              aria-label="Filter by category"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="rounded-sm border border-admin-line bg-white px-3 py-2 text-xs text-admin-obsidian"
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by stock status"
              value={stockFilter}
              onChange={(e) => {
                setStockFilter(e.target.value as 'all' | 'in_stock' | 'low_stock' | 'out_of_stock');
                setPage(1);
              }}
              className="rounded-sm border border-admin-line bg-white px-3 py-2 text-xs text-admin-obsidian"
            >
              <option value="all">All stock levels</option>
              <option value="out_of_stock">Out of stock (0)</option>
              <option value="low_stock">Low stock (1–3)</option>
              <option value="in_stock">In stock (4+)</option>
            </select>
            <select
              aria-label="Filter by variant status"
              value={variantFilter}
              onChange={(e) => {
                setVariantFilter(e.target.value as 'all' | 'active' | 'inactive');
                setPage(1);
              }}
              className="rounded-sm border border-admin-line bg-white px-3 py-2 text-xs text-admin-obsidian"
            >
              <option value="all">Active and inactive</option>
              <option value="active">Active only</option>
              <option value="inactive">Inactive only</option>
            </select>
            {q || category || stockFilter !== 'all' || variantFilter !== 'all' ? (
              <button
                type="button"
                onClick={() => {
                  setQ('');
                  setSearchInput('');
                  setCategory('');
                  setStockFilter('all');
                  setVariantFilter('all');
                  setPage(1);
                }}
                className="font-mono text-[10px] uppercase tracking-[0.14em] text-admin-wine hover:underline"
              >
                Reset
              </button>
            ) : null}
            <ExportButton
              kind="inventory"
              params={{ q, category, stockStatus: stockFilter, variantStatus: variantFilter }}
              onError={(text) => setFeedback({ tone: 'negative', text })}
            />
          </div>
        </div>

        {loading ? (
          <div className="space-y-3 p-5">
            <SkeletonLine className="h-10" />
            <SkeletonLine className="h-10" />
            <SkeletonLine className="h-10" />
          </div>
        ) : error ? (
          <EmptyState icon="alert" title="Inventory unavailable" description={error} />
        ) : items.length === 0 ? (
          <EmptyState icon="bag" title="No variants matched" description="Try clearing your search or stock filter." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-admin-line bg-admin-linen/45 font-mono text-[10px] uppercase tracking-[0.15em] text-admin-muted">
                  <th className="px-5 py-3 font-medium">SKU</th>
                  <th className="px-3 py-3 font-medium">Product / Variant</th>
                  <th className="px-3 py-3 font-medium">Category</th>
                  <th className="px-3 py-3 text-right font-medium">Unit price</th>
                  <th className="px-3 py-3 font-medium">Availability</th>
                  <th className="px-3 py-3 text-right font-medium">Units</th>
                  {canManage ? <th className="px-5 py-3 text-right font-medium">Adjust</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-admin-line">
                {items.map((item) => (
                  <tr key={item.variantId} className="hover:bg-admin-linen/25">
                    <td className="whitespace-nowrap px-5 py-3 font-mono font-medium text-admin-obsidian">{item.sku}</td>
                    <td className="px-3 py-3">
                      <Link
                        href={`/admin/store/products/${item.productId}`}
                        className="font-medium text-admin-obsidian hover:text-admin-wine"
                      >
                        {item.productName}
                      </Link>
                      <p className="text-[11px] text-admin-muted">{formatOptionValues(item.optionValues)}</p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-admin-charcoal">{item.categoryName}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums text-admin-obsidian">
                      {formatMoney(item.effectivePrice, item.currency)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <div className="flex items-center gap-1.5">
                        <StatusPill label={stockLabel(item.stockStatus)} tone={stockTone(item.stockStatus)} />
                        {!item.isActive ? <StatusPill label="Inactive" /> : null}
                        {!item.isPublished ? <StatusPill label="Draft" /> : null}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-sm font-medium tabular-nums text-admin-obsidian">
                      {item.stockQuantity}
                    </td>
                    {canManage ? (
                      <td className="whitespace-nowrap px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openAdjust(item)}
                          className="rounded-sm border border-admin-line px-2.5 py-1 text-[11px] font-medium text-admin-obsidian hover:bg-admin-linen"
                        >
                          Adjust stock
                        </button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-admin-line px-5 py-3 text-xs text-admin-muted">
          <span className="font-mono text-[11px]">
            {meta.total} variant{meta.total === 1 ? '' : 's'} · Page {meta.page} of {meta.totalPages}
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

      <StockHistoryPanel refreshKey={historyKey} />

      {/* Adjust Stock Modal */}
      {target ? (
        <AdminDialog open onClose={() => setTarget(null)} labelledBy="adjust-stock-title" busy={adjusting}>
          <div>
            <div className="flex items-start justify-between gap-4 border-b border-admin-line pb-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-admin-wine">Atomic Adjustment</p>
                <h3 id="adjust-stock-title" className="mt-1 font-display text-2xl font-semibold text-admin-obsidian">
                  Adjust stock
                </h3>
                <p className="mt-1 font-mono text-[11px] text-admin-muted">
                  {target.sku} · Current: {target.stockQuantity} units
                </p>
              </div>
              <button type="button" onClick={() => setTarget(null)} aria-label="Close" className="p-1 text-admin-muted">
                <Icon name="close" className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAdjust} className="mt-4 space-y-4">
              {adjustError ? (
                <div role="alert" className="rounded-sm border border-admin-wine/30 bg-admin-wine/5 px-3 py-2 text-xs text-admin-wine">
                  {adjustError}
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={mode === 'delta'}
                  onClick={() => {
                    setMode('delta');
                    setValueInput('');
                  }}
                  className={`rounded-sm border px-3 py-2 text-xs font-medium ${
                    mode === 'delta'
                      ? 'border-admin-obsidian bg-admin-obsidian text-white'
                      : 'border-admin-line text-admin-charcoal hover:bg-admin-linen'
                  }`}
                >
                  Add / subtract (+/-)
                </button>
                <button
                  type="button"
                  aria-pressed={mode === 'set'}
                  onClick={() => {
                    setMode('set');
                    setValueInput(String(target.stockQuantity));
                  }}
                  className={`rounded-sm border px-3 py-2 text-xs font-medium ${
                    mode === 'set'
                      ? 'border-admin-obsidian bg-admin-obsidian text-white'
                      : 'border-admin-line text-admin-charcoal hover:bg-admin-linen'
                  }`}
                >
                  Set exact count
                </button>
              </div>

              <div>
                <label htmlFor="adj-val" className="block text-xs font-medium text-admin-charcoal">
                  {mode === 'delta' ? 'Quantity delta (e.g. +10 or -2)' : 'New stock quantity'}
                </label>
                <input
                  id="adj-val"
                  type="number"
                  inputMode="numeric"
                  step={1}
                  required
                  data-autofocus
                  aria-describedby="adj-preview"
                  value={valueInput}
                  placeholder={mode === 'delta' ? 'e.g. 5 or -2' : undefined}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => setValueInput(e.target.value)}
                  className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 font-mono text-sm text-admin-obsidian"
                />
                {previewQty !== null ? (
                  <p id="adj-preview" aria-live="polite" className={`mt-1.5 font-mono text-[11px] ${previewQty < 0 ? 'text-admin-wine' : 'text-admin-muted'}`}>
                    Resulting stock: {target.stockQuantity} → {previewQty} units
                    {previewQty < 0 ? ' — stock cannot go below zero' : ''}
                  </p>
                ) : null}
              </div>

              <div>
                <label htmlFor="adj-reason" className="block text-xs font-medium text-admin-charcoal">
                  Reason *
                </label>
                <select
                  id="adj-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="mt-1 w-full rounded-sm border border-admin-line bg-white px-3 py-2 text-xs text-admin-obsidian"
                >
                  <option value="restock">Restock</option>
                  <option value="manual_correction">Manual correction</option>
                  <option value="damaged">Damaged / write-off</option>
                  <option value="returned">Customer return</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div>
                <label htmlFor="adj-note" className="block text-xs font-medium text-admin-charcoal">
                  Audit note (optional)
                </label>
                <textarea
                  id="adj-note"
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional reference or explanation"
                  className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-xs text-admin-obsidian"
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-admin-line pt-4">
                <button
                  type="button"
                  onClick={() => setTarget(null)}
                  className="rounded-sm border border-admin-line px-4 py-2 text-xs font-medium text-admin-charcoal hover:bg-admin-linen"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adjusting || previewQty === null || previewQty < 0 || (mode === 'delta' && parsedValue === 0) || previewQty === target.stockQuantity}
                  className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white hover:bg-admin-charcoal disabled:opacity-50"
                >
                  {adjusting ? 'Saving…' : 'Record adjustment'}
                </button>
              </div>
            </form>
          </div>
        </AdminDialog>
      ) : null}
    </div>
  );
}
