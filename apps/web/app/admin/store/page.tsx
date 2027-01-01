'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ConfirmDialog, EmptyState, Panel, SkeletonLine, StatusPill } from '@/components/admin/AdminPrimitives';
import { useAdmin } from '@/components/admin/AdminProvider';
import { ExportButton } from '@/components/admin/ExportButton';
import { ProductAttributesEditor } from '@/components/admin/ProductAttributesEditor';
import { StoreSubNav } from '@/components/admin/StoreSubNav';
import { Thumb } from '@/components/admin/Thumb';
import { Icon } from '@/components/ui/Icon';
import { formatMoney, slugify } from '@/lib/admin/format';
import type { AdminCategoryOption, AdminProductDetail, AdminProductListItem, AdminSettings, PaginationMeta } from '@/lib/admin/types';
import { PRIMARY_CURRENCY } from '@/lib/site';

interface PendingProductAction {
  product: AdminProductListItem;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  /** Sent as a change to the product, or null to delete it. */
  payload: Record<string, unknown> | null;
}

export default function AdminStoreProductsPage() {
  const { hasPermission } = useAdmin();
  const canManage = hasPermission('store:manage');

  const [categories, setCategories] = useState<AdminCategoryOption[]>([]);
  const [products, setProducts] = useState<AdminProductListItem[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, pageSize: 12, total: 0, totalPages: 1 });

  const [q, setQ] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState<'all' | 'published' | 'draft' | 'archived'>('all');
  const [stockFilter, setStockFilter] = useState<'all' | AdminProductListItem['stockStatus']>('all');
  const [page, setPage] = useState(1);
  const [ready, setReady] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'positive' | 'negative'; text: string } | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingProductAction | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  // Create Product Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formSlug, setFormSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [formCategoryId, setFormCategoryId] = useState('');
  const [primaryCurrency, setPrimaryCurrency] = useState<string>(PRIMARY_CURRENCY);
  const [formCurrency, setFormCurrency] = useState<string>(PRIMARY_CURRENCY);
  const [formPrice, setFormPrice] = useState('');
  const [formShortDesc, setFormShortDesc] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formSpecifications, setFormSpecifications] = useState<AdminProductDetail['specifications']>([]);
  const [formOptions, setFormOptions] = useState<AdminProductDetail['options']>([]);
  const [formPublished, setFormPublished] = useState(false);
  const [formDemo, setFormDemo] = useState(false);
  const [formSku, setFormSku] = useState('');
  const [formStock, setFormStock] = useState('0');
  const [formImgSrc, setFormImgSrc] = useState('');
  const [formImgAlt, setFormImgAlt] = useState('');

  useEffect(() => {
    // Deep links from the dashboard and reports, e.g. ?stockStatus=low_stock.
    const sp = new URLSearchParams(window.location.search);
    const stock = sp.get('stockStatus');
    if (stock === 'in_stock' || stock === 'low_stock' || stock === 'out_of_stock') setStockFilter(stock);
    const state = sp.get('status');
    if (state === 'published' || state === 'draft' || state === 'archived') setStatus(state);
    setReady(true);
    fetch('/api/admin/store/categories', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => r.json())
      .then((body: { data?: AdminCategoryOption[] }) => {
        if (body.data) {
          setCategories(body.data);
          setFormCategoryId((prev) => prev || body.data?.[0]?.id || '');
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!canManage) return;
    fetch('/api/admin/settings', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => r.json())
      .then((body: { data?: AdminSettings }) => {
        if (!body.data) return;
        const { primaryCurrency: chosen } = body.data;
        setPrimaryCurrency(chosen);
        setFormCurrency((entered) => (entered === PRIMARY_CURRENCY ? chosen : entered));
      })
      .catch(() => undefined);
  }, [canManage]);

  const load = useCallback(async () => {
    if (!ready) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        status,
        stockStatus: stockFilter,
        page: String(page),
        pageSize: '12'
      });
      if (q) params.set('q', q);
      if (category) params.set('category', category);

      const res = await fetch(`/api/admin/store/products?${params.toString()}`, {
        credentials: 'same-origin',
        cache: 'no-store'
      });
      const body = (await res.json().catch(() => null)) as {
        data?: AdminProductListItem[];
        meta?: PaginationMeta;
        error?: { message?: string };
      } | null;
      if (!res.ok || !body?.data) {
        setError(body?.error?.message ?? 'Unable to load products.');
        return;
      }
      setProducts(body.data);
      if (body.meta) setMeta(body.meta);
    } catch {
      setError('Could not reach the administration API.');
    } finally {
      setLoading(false);
    }
  }, [category, page, q, ready, status, stockFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const applySearch = (e: FormEvent) => {
    e.preventDefault();
    setPage(1);
    setQ(searchInput.trim());
  };

  const resetCreateForm = () => {
    setFormName('');
    setFormSlug('');
    setSlugTouched(false);
    setFormCategoryId(categories[0]?.id ?? '');
    setFormCurrency(primaryCurrency);
    setFormPrice('');
    setFormShortDesc('');
    setFormDesc('');
    setFormSpecifications([]);
    setFormOptions([]);
    setFormPublished(false);
    setFormDemo(false);
    setFormSku('');
    setFormStock('0');
    setFormImgSrc('');
    setFormImgAlt('');
    setCreateError(null);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const payload: Record<string, unknown> = {
        categoryId: formCategoryId,
        name: formName.trim(),
        slug: formSlug.trim(),
        shortDescription: formShortDesc.trim(),
        description: formDesc.trim(),
        specifications: formSpecifications,
        options: formOptions,
        currency: formCurrency.trim().toUpperCase(),
        basePrice: formPrice.trim(),
        isPublished: formPublished,
        isDemo: formDemo
      };
      if (formSku.trim()) {
        payload.initialVariant = {
          sku: formSku.trim(),
          optionValues: Object.fromEntries(formOptions.map((option) => [option.key, option.values[0]?.value]).filter((entry) => Boolean(entry[1]))),
          stockQuantity: Number(formStock) || 0
        };
      }
      if (formImgSrc.trim()) {
        payload.initialImage = {
          src: formImgSrc.trim(),
          alt: formImgAlt.trim() || formName.trim()
        };
      }

      const res = await fetch('/api/admin/store/products', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(payload)
      });
      const body = (await res.json().catch(() => null)) as {
        data?: { name: string; slug: string };
        error?: { message?: string; details?: { path?: string; message: string }[] };
      } | null;

      if (!res.ok) {
        const d = body?.error?.details?.[0];
        setCreateError(d ? `${d.path ? `${d.path}: ` : ''}${d.message}` : body?.error?.message ?? 'Could not create product.');
        return;
      }

      setCreateOpen(false);
      resetCreateForm();
      setFeedback({ tone: 'positive', text: `Created product "${body?.data?.name}".` });
      await load();
    } catch {
      setCreateError('Could not reach the administration API.');
    } finally {
      setCreating(false);
    }
  };

  const executePendingAction = async () => {
    if (!pendingAction) return;
    setActionBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/store/products/${pendingAction.product.id}`, {
        credentials: 'same-origin',
        ...(pendingAction.payload
          ? { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(pendingAction.payload) }
          : { method: 'DELETE' })
      });
      const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      if (!res.ok) {
        setFeedback({ tone: 'negative', text: body?.error?.message ?? (pendingAction.payload ? 'Update failed.' : 'The product could not be deleted.') });
        return;
      }
      setFeedback({ tone: 'positive', text: `${pendingAction.payload ? 'Updated' : 'Deleted'} "${pendingAction.product.name}".` });
      // Deleting the only product on the last page would otherwise leave an empty page.
      if (!pendingAction.payload && products.length === 1 && page > 1) setPage(page - 1);
      else await load();
    } catch {
      setFeedback({ tone: 'negative', text: 'Could not reach the administration API.' });
    } finally {
      setActionBusy(false);
      setPendingAction(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <StoreSubNav />
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/store"
            className="inline-flex items-center gap-1.5 rounded-sm border border-admin-line bg-white px-3 py-2 text-xs font-medium text-admin-charcoal hover:bg-admin-linen"
          >
            Public Store
            <Icon name="external-link" className="h-3.5 w-3.5 text-admin-muted" />
          </Link>
          {canManage ? (
            <button
              type="button"
              onClick={() => {
                resetCreateForm();
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-sm bg-admin-obsidian px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-admin-charcoal"
            >
              <Icon name="plus" className="h-3.5 w-3.5" />
              New product
            </button>
          ) : null}
        </div>
      </div>

      {!canManage ? (
        <div className="rounded-sm border border-admin-line bg-white px-4 py-3 text-xs text-admin-muted">
          You have <span className="font-medium text-admin-charcoal">read-only</span> access to the Store catalogue. Creating, editing, publishing, and archiving require <span className="font-mono text-admin-wine">store:manage</span>.
        </div>
      ) : null}

      {feedback ? (
        <div
          role={feedback.tone === 'negative' ? 'alert' : 'status'}
          className={`flex items-center justify-between rounded-sm border px-4 py-3 text-xs ${
            feedback.tone === 'positive'
              ? 'border-emerald-700/20 bg-emerald-50 text-emerald-900'
              : 'border-admin-wine/30 bg-admin-wine/5 text-admin-wine'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="font-mono text-[10px] uppercase">
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Filters */}
      <Panel>
        <div className="flex flex-col gap-3 border-b border-admin-line px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <form onSubmit={applySearch} className="flex w-full max-w-md items-center gap-2">
            <div className="relative flex-1">
              <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-admin-subtle" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                aria-label="Search products"
                placeholder="Search by product name, slug, or SKU…"
                className="w-full rounded-sm border border-admin-line bg-white py-2 pl-9 pr-3 text-xs text-admin-obsidian placeholder:text-admin-subtle focus:border-admin-obsidian focus:outline-none"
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
              className="rounded-sm border border-admin-line bg-white px-3 py-2 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.groupName ? `${c.groupName} — ` : ''}
                  {c.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by publication status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as 'all' | 'published' | 'draft' | 'archived');
                setPage(1);
              }}
              className="rounded-sm border border-admin-line bg-white px-3 py-2 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
            >
              <option value="all">All statuses</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>

            <select
              aria-label="Filter by stock level"
              value={stockFilter}
              onChange={(e) => {
                setStockFilter(e.target.value as typeof stockFilter);
                setPage(1);
              }}
              className="rounded-sm border border-admin-line bg-white px-3 py-2 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
            >
              <option value="all">All stock levels</option>
              <option value="out_of_stock">Out of stock (0)</option>
              <option value="low_stock">Low stock</option>
              <option value="in_stock">In stock (4+)</option>
            </select>

            {(q || category || status !== 'all' || stockFilter !== 'all') ? (
              <button
                type="button"
                onClick={() => {
                  setQ('');
                  setSearchInput('');
                  setCategory('');
                  setStatus('all');
                  setStockFilter('all');
                  setPage(1);
                }}
                className="font-mono text-[10px] uppercase tracking-[0.14em] text-admin-wine hover:underline"
              >
                Reset
              </button>
            ) : null}
            <ExportButton
              kind="products"
              params={{ q, category, status, stockStatus: stockFilter }}
              onError={(text) => setFeedback({ tone: 'negative', text })}
            />
          </div>
        </div>

        {loading ? (
          <div className="space-y-3 p-5">
            <SkeletonLine className="h-12" />
            <SkeletonLine className="h-12" />
            <SkeletonLine className="h-12" />
          </div>
        ) : error ? (
          <EmptyState icon="alert" title="Unable to load products" description={error} />
        ) : products.length === 0 ? (
          <EmptyState
            icon="bag"
            title="No matching products"
            description="No Store products matched your current search or filter criteria."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-admin-line bg-admin-linen/45 font-mono text-[10px] uppercase tracking-[0.15em] text-admin-muted">
                  <th className="px-5 py-3 font-medium">Product</th>
                  <th className="px-3 py-3 font-medium">Category</th>
                  <th className="px-3 py-3 font-medium">State</th>
                  <th className="px-3 py-3 text-right font-medium">Variants</th>
                  <th className="px-3 py-3 text-right font-medium">Stock</th>
                  <th className="px-3 py-3 text-right font-medium">Base price</th>
                  <th className="px-5 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-admin-line">
                {products.map((p) => {
                  const isArchived = Boolean(p.archivedAt);
                  return (
                    <tr key={p.id} className="transition-colors hover:bg-admin-linen/25">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          {p.image ? (
                            <Thumb src={p.image.src} alt={p.image.alt} className="h-10 w-10 shrink-0 rounded-sm border border-admin-line" />
                          ) : (
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm border border-dashed border-admin-line bg-admin-linen text-admin-subtle">
                              <Icon name="image" className="h-4 w-4" />
                            </span>
                          )}
                          <div className="min-w-0">
                            <Link
                              href={`/admin/store/products/${p.id}`}
                              className="block truncate font-medium text-admin-obsidian hover:text-admin-wine"
                            >
                              {p.name}
                            </Link>
                            <p className="truncate font-mono text-[11px] text-admin-subtle">{p.slug}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-admin-charcoal">
                        {p.groupName ? <span className="text-admin-muted">{p.groupName} / </span> : null}
                        {p.categoryName}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5">
                        <div className="flex items-center gap-1.5">
                          {isArchived ? (
                            <StatusPill label="Archived" tone="negative" />
                          ) : (
                            <StatusPill
                              label={p.isPublished ? 'Published' : 'Draft'}
                              tone={p.isPublished ? 'positive' : 'neutral'}
                            />
                          )}
                          {p.isDemo ? <StatusPill label={p.hiddenAsDemo ? 'Demo · hidden' : 'Demo'} tone="pending" /> : null}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono tabular-nums text-admin-charcoal">
                        {p.variantCount}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-right">
                        <span
                          className={`font-mono tabular-nums ${
                            p.stockStatus === 'out_of_stock'
                              ? 'text-admin-wine'
                              : p.stockStatus === 'low_stock'
                                ? 'text-amber-800'
                                : 'text-admin-charcoal'
                          }`}
                        >
                          {p.stockUnits}
                        </span>
                        {p.stockStatus !== 'in_stock' ? (
                          <Link
                            href={`/admin/store/inventory?q=${encodeURIComponent(p.slug)}`}
                            className="mt-0.5 block text-[10px] text-admin-muted underline decoration-admin-line underline-offset-2 hover:text-admin-wine"
                          >
                            {p.stockStatus === 'out_of_stock' ? 'Out of stock' : 'Low stock'}
                          </Link>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono tabular-nums text-admin-obsidian">
                        {formatMoney(p.basePrice, p.currency)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <div className="ml-auto flex w-40 flex-wrap items-center justify-end gap-1.5">
                          <Link
                            href={`/admin/store/products/${p.id}`}
                            className="rounded-sm border border-admin-line px-2.5 py-1 text-[11px] font-medium text-admin-obsidian hover:bg-admin-linen"
                          >
                            {canManage ? 'Manage' : 'View'}
                          </Link>
                          {canManage && !isArchived ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPendingAction({
                                  product: p,
                                  title: p.isPublished ? 'Unpublish product?' : 'Publish product?',
                                  description: p.isPublished
                                    ? `"${p.name}" will immediately be hidden from the public Store catalogue.`
                                    : p.hiddenAsDemo
                                      ? `"${p.name}" is marked as a demonstration, so customers will not see it. Open it to remove that mark.`
                                      : `"${p.name}" will become visible in the public Store catalogue (provided it has at least one active variant).`,
                                  confirmLabel: p.isPublished ? 'Unpublish' : 'Publish',
                                  payload: { isPublished: !p.isPublished }
                                })
                              }
                              className="rounded-sm border border-admin-line px-2.5 py-1 text-[11px] font-medium text-admin-charcoal hover:bg-admin-linen"
                            >
                              {p.isPublished ? 'Unpublish' : 'Publish'}
                            </button>
                          ) : null}
                          {canManage ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPendingAction({
                                  product: p,
                                  title: isArchived ? 'Restore product?' : 'Archive product?',
                                  description: isArchived
                                    ? `"${p.name}" will be restored as a Draft so you can review and publish it when ready.`
                                    : `"${p.name}" will be safely archived and unpublished from the public Store. Historical orders and variants are preserved.`,
                                  confirmLabel: isArchived ? 'Restore' : 'Archive',
                                  destructive: !isArchived,
                                  payload: { archived: !isArchived }
                                })
                              }
                              className={`rounded-sm border px-2.5 py-1 text-[11px] font-medium ${
                                isArchived
                                  ? 'border-emerald-700/30 text-emerald-800 hover:bg-emerald-50'
                                  : 'border-admin-wine/30 text-admin-wine hover:bg-admin-wine/5'
                              }`}
                            >
                              {isArchived ? 'Restore' : 'Archive'}
                            </button>
                          ) : null}
                          {canManage ? (
                            <button
                              type="button"
                              aria-label={`Delete ${p.name}`}
                              onClick={() =>
                                setPendingAction({
                                  product: p,
                                  title: 'Delete product permanently?',
                                  description: `"${p.name}" and its variants, images and stock history will be deleted, and it will be removed from any customer's basket. This cannot be undone. A product that is part of past orders cannot be deleted, only archived.`,
                                  confirmLabel: 'Delete permanently',
                                  destructive: true,
                                  payload: null
                                })
                              }
                              className="rounded-sm border border-admin-wine/30 px-2.5 py-1 text-[11px] font-medium text-admin-wine hover:bg-admin-wine/5"
                            >
                              Delete
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-admin-line px-5 py-3 text-xs text-admin-muted">
          <span className="font-mono text-[11px]">
            {meta.total} product{meta.total === 1 ? '' : 's'} · Page {meta.page} of {meta.totalPages}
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

      {/* Create Product Modal */}
      {createOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-admin-obsidian/55 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-product-title"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-sm border border-admin-line bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-admin-line pb-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-admin-wine">Store Catalogue</p>
                <h3 id="create-product-title" className="mt-1 font-display text-2xl font-semibold text-admin-obsidian">
                  Create product
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="rounded-sm p-1 text-admin-muted hover:bg-admin-linen"
              >
                <Icon name="close" className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-5 space-y-5">
              {createError ? (
                <div role="alert" className="rounded-sm border border-admin-wine/30 bg-admin-wine/5 px-3.5 py-2.5 text-xs text-admin-wine">
                  {createError}
                </div>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="cp-name" className="block text-xs font-medium text-admin-charcoal">
                    Product name *
                  </label>
                  <input
                    id="cp-name"
                    required
                    value={formName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormName(val);
                      if (!slugTouched) setFormSlug(slugify(val));
                    }}
                    className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-sm text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="cp-slug" className="block text-xs font-medium text-admin-charcoal">
                    Slug *
                  </label>
                  <input
                    id="cp-slug"
                    required
                    value={formSlug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setFormSlug(e.target.value);
                    }}
                    placeholder="product-url-slug"
                    className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 font-mono text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="sm:col-span-1">
                  <label htmlFor="cp-category" className="block text-xs font-medium text-admin-charcoal">
                    Category *
                  </label>
                  <select
                    id="cp-category"
                    required
                    value={formCategoryId}
                    onChange={(e) => setFormCategoryId(e.target.value)}
                    className="mt-1 w-full rounded-sm border border-admin-line bg-white px-3 py-2 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="cp-currency" className="block text-xs font-medium text-admin-charcoal">
                    Currency (ISO 4217) *
                  </label>
                  <input
                    id="cp-currency"
                    required
                    maxLength={3}
                    value={formCurrency}
                    onChange={(e) => setFormCurrency(e.target.value.toUpperCase())}
                    placeholder={primaryCurrency}
                    aria-describedby="cp-currency-note"
                    className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 font-mono text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
                  />
                  <p id="cp-currency-note" className="mt-1 text-[11px] text-admin-muted">{primaryCurrency} is URJ&rsquo;s main currency.</p>
                </div>
                <div>
                  <label htmlFor="cp-price" className="block text-xs font-medium text-admin-charcoal">
                    Base price *
                  </label>
                  <input
                    id="cp-price"
                    required
                    inputMode="decimal"
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    placeholder="125.00"
                    className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 font-mono text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="cp-short" className="block text-xs font-medium text-admin-charcoal">
                  Short description
                </label>
                <input
                  id="cp-short"
                  value={formShortDesc}
                  onChange={(e) => setFormShortDesc(e.target.value)}
                  className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="cp-desc" className="block text-xs font-medium text-admin-charcoal">
                  Full description
                </label>
                <textarea
                  id="cp-desc"
                  rows={3}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
                />
              </div>

              <ProductAttributesEditor
                specifications={formSpecifications}
                options={formOptions}
                onSpecificationsChange={setFormSpecifications}
                onOptionsChange={setFormOptions}
              />

              <div className="rounded-sm border border-admin-line bg-admin-linen/40 p-4">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-admin-muted">
                  Optional initial variant
                </p>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="cp-sku" className="block text-xs font-medium text-admin-charcoal">
                      SKU
                    </label>
                    <input
                      id="cp-sku"
                      value={formSku}
                      onChange={(e) => setFormSku(e.target.value)}
                      placeholder="URJ-PROD-001"
                      className="mt-1 w-full rounded-sm border border-admin-line bg-white px-3 py-2 font-mono text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="cp-stock" className="block text-xs font-medium text-admin-charcoal">
                      Initial stock quantity
                    </label>
                    <input
                      id="cp-stock"
                      type="number"
                      min={0}
                      value={formStock}
                      onChange={(e) => setFormStock(e.target.value)}
                      className="mt-1 w-full rounded-sm border border-admin-line bg-white px-3 py-2 font-mono text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-sm border border-admin-line bg-admin-linen/40 p-4">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-admin-muted">
                  Optional primary image
                </p>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="cp-img-src" className="block text-xs font-medium text-admin-charcoal">
                      Site image path
                    </label>
                    <input
                      id="cp-img-src"
                      value={formImgSrc}
                      onChange={(e) => setFormImgSrc(e.target.value)}
                      placeholder="/images/urj/..."
                      aria-describedby="cp-img-hint"
                      className="mt-1 w-full rounded-sm border border-admin-line bg-white px-3 py-2 font-mono text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
                    />
                    <p id="cp-img-hint" className="mt-1 text-[11px] text-admin-subtle">
                      Optional. To upload photographs, create the product first and use its Media panel.
                    </p>
                  </div>
                  <div>
                    <label htmlFor="cp-img-alt" className="block text-xs font-medium text-admin-charcoal">
                      Alt text
                    </label>
                    <input
                      id="cp-img-alt"
                      value={formImgAlt}
                      onChange={(e) => setFormImgAlt(e.target.value)}
                      placeholder="Describe the photograph"
                      className="mt-1 w-full rounded-sm border border-admin-line bg-white px-3 py-2 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6">
                <label className="flex items-center gap-2 text-xs text-admin-charcoal">
                  <input
                    type="checkbox"
                    checked={formPublished}
                    onChange={(e) => setFormPublished(e.target.checked)}
                    className="h-3.5 w-3.5 rounded-sm border-admin-line accent-admin-obsidian"
                  />
                  Publish immediately
                </label>
                <label className="flex items-center gap-2 text-xs text-admin-charcoal">
                  <input
                    type="checkbox"
                    checked={formDemo}
                    onChange={(e) => setFormDemo(e.target.checked)}
                    className="h-3.5 w-3.5 rounded-sm border-admin-line accent-admin-obsidian"
                  />
                  Demonstration item (never shown to customers)
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-admin-line pt-4">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-sm border border-admin-line px-4 py-2 text-xs font-medium text-admin-charcoal hover:bg-admin-linen"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white hover:bg-admin-charcoal disabled:opacity-60"
                >
                  {creating ? 'Creating…' : 'Create product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.title ?? ''}
        description={pendingAction?.description ?? ''}
        confirmLabel={pendingAction?.confirmLabel ?? 'Confirm'}
        destructive={pendingAction?.destructive}
        busy={actionBusy}
        onConfirm={executePendingAction}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
}
