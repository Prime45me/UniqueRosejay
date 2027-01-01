'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { FeedbackBanner } from '@/components/admin/AdminDialog';
import { ConfirmDialog, EmptyState, Panel, SkeletonLine, StatusPill } from '@/components/admin/AdminPrimitives';
import { useAdmin } from '@/components/admin/AdminProvider';
import { ProductAttributesEditor } from '@/components/admin/ProductAttributesEditor';
import { ProductImageManager } from '@/components/admin/ProductImageManager';
import { StoreSubNav } from '@/components/admin/StoreSubNav';
import { Icon } from '@/components/ui/Icon';
import { formatDateTime, formatMoney, formatOptionValues } from '@/lib/admin/format';
import type { AdminCategoryOption, AdminProductDetail, AdminProductVariant } from '@/lib/admin/types';
import { PRIMARY_CURRENCY } from '@/lib/site';

function parseOptionPairs(raw: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const v = trimmed.slice(eq + 1).trim();
    if (k && v) result[k] = v;
  }
  return result;
}

function serializeOptionPairs(values: Record<string, string>): string {
  return Object.entries(values)
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
}

export default function AdminProductDetailPage() {
  const params = useParams<{ id: string }>();
  const productId = String(params.id ?? '');
  const { hasPermission } = useAdmin();
  const canManage = hasPermission('store:manage');

  const [product, setProduct] = useState<AdminProductDetail | null>(null);
  const [categories, setCategories] = useState<AdminCategoryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletedName, setDeletedName] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'positive' | 'negative'; text: string } | null>(null);
  const dismissFeedback = useCallback(() => setFeedback(null), []);

  // Editable product state
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [currency, setCurrency] = useState<string>(PRIMARY_CURRENCY);
  const [basePrice, setBasePrice] = useState('');
  const [shortDesc, setShortDesc] = useState('');
  const [desc, setDesc] = useState('');
  const [careNotes, setCareNotes] = useState('');
  const [editorialNote, setEditorialNote] = useState('');
  const [highlightSpec, setHighlightSpec] = useState('');
  const [specifications, setSpecifications] = useState<AdminProductDetail['specifications']>([]);
  const [options, setOptions] = useState<AdminProductDetail['options']>([]);
  const [optionValueRenames, setOptionValueRenames] = useState<{ key: string; from: string; to: string }[]>([]);
  const [isFeatured, setIsFeatured] = useState(false);
  const [isDemo, setIsDemo] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);


  // Variant modal
  const [variantModalOpen, setVariantModalOpen] = useState(false);
  const [editingVariant, setEditingVariant] = useState<AdminProductVariant | null>(null);
  const [vSku, setVSku] = useState('');
  const [vOptionsText, setVOptionsText] = useState('');
  const [vPriceOverride, setVPriceOverride] = useState('');
  const [vStock, setVStock] = useState('0');
  const [vActive, setVActive] = useState(true);
  const [vError, setVError] = useState<string | null>(null);
  const [savingVariant, setSavingVariant] = useState(false);

  // Confirm dialogs
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    destructive?: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const hydrate = (p: AdminProductDetail) => {
    setProduct(p);
    setName(p.name);
    setSlug(p.slug);
    setCategoryId(p.categoryId);
    setCurrency(p.currency);
    setBasePrice(p.basePrice);
    setShortDesc(p.shortDescription);
    setDesc(p.description);
    setCareNotes(p.careNotes ?? '');
    setEditorialNote(p.editorialNote ?? '');
    setHighlightSpec(p.highlightSpec ?? '');
    setSpecifications(p.specifications ?? []);
    setOptions(p.options ?? []);
    setOptionValueRenames([]);
    setIsFeatured(p.isFeatured);
    setIsDemo(p.isDemo);
  };

  const load = useCallback(async () => {
    if (!productId) return;
    setLoading(true);
    setError(null);
    try {
      const [prodRes, catRes] = await Promise.all([
        fetch(`/api/admin/store/products/${productId}`, { credentials: 'same-origin', cache: 'no-store' }),
        fetch('/api/admin/store/categories', { credentials: 'same-origin', cache: 'no-store' })
      ]);
      const prodBody = (await prodRes.json().catch(() => null)) as {
        data?: AdminProductDetail;
        error?: { message?: string };
      } | null;
      const catBody = (await catRes.json().catch(() => null)) as { data?: AdminCategoryOption[] } | null;
      if (!prodRes.ok || !prodBody?.data) {
        setError(prodBody?.error?.message ?? 'Product not found.');
        return;
      }
      hydrate(prodBody.data);
      if (catBody?.data) setCategories(catBody.data);
    } catch {
      setError('Could not reach the administration API.');
    } finally {
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    void load();
  }, [load]);

  /** After a media change, refresh only the image list so unsaved metadata edits are never overwritten. */
  const refreshImages = useCallback(async () => {
    if (!productId) return;
    try {
      const res = await fetch(`/api/admin/store/products/${productId}`, { credentials: 'same-origin', cache: 'no-store' });
      const body = (await res.json().catch(() => null)) as { data?: AdminProductDetail } | null;
      if (res.ok && body?.data) {
        const fresh = body.data;
        setProduct((prev) => (prev ? { ...prev, images: fresh.images, updatedAt: fresh.updatedAt } : fresh));
      }
    } catch {
      // The manager already reported the outcome; a failed refresh leaves the current list in place.
    }
  }, [productId]);

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!product) return;
    setSavingProduct(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/store/products/${product.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          name: name.trim(),
          slug: slug.trim(),
          categoryId,
          // Sent only when edited, so saving other fields never rewrites or re-validates an older stored code.
          ...(currency.trim().toUpperCase() !== product.currency ? { currency: currency.trim().toUpperCase() } : {}),
          basePrice: basePrice.trim(),
          shortDescription: shortDesc.trim(),
          description: desc.trim(),
          careNotes: careNotes.trim(),
          editorialNote: editorialNote.trim(),
          highlightSpec: highlightSpec.trim(),
          specifications,
          options,
          optionValueRenames,
          isFeatured,
          isDemo
        })
      });
      const body = (await res.json().catch(() => null)) as {
        data?: AdminProductDetail;
        error?: { message?: string; details?: { path?: string; message: string }[] };
      } | null;
      if (!res.ok || !body?.data) {
        const d = body?.error?.details?.[0];
        setFeedback({ tone: 'negative', text: d ? `${d.path ? `${d.path}: ` : ''}${d.message}` : body?.error?.message ?? 'Save failed.' });
        return;
      }
      hydrate(body.data);
      setFeedback({ tone: 'positive', text: 'Product changes saved.' });
    } catch {
      setFeedback({ tone: 'negative', text: 'Could not reach the administration API.' });
    } finally {
      setSavingProduct(false);
    }
  };

  const recordOptionValueRename = (key: string, from: string, to: string) => {
    if (from === to) return;
    setOptionValueRenames((current) => {
      const chained = current.findIndex((rename) => rename.key === key && rename.to === from);
      if (chained !== -1) {
        const rename = current[chained];
        if (rename.from === to) return current.filter((_, index) => index !== chained);
        return current.map((item, index) => index === chained ? { ...item, to } : item);
      }
      const existing = current.findIndex((rename) => rename.key === key && rename.from === from);
      if (existing !== -1) {
        if (current[existing].to === to) return current;
        return current.map((item, index) => index === existing ? { ...item, to } : item);
      }
      if (!product?.options.some((option) => option.key === key && option.values.some((value) => value.value === from))) {
        return current;
      }
      return [...current, { key, from, to }];
    });
  };

  const handleOptionsChange = (nextOptions: AdminProductDetail['options']) => {
    const nextKeys = new Set(nextOptions.map((option) => option.key));
    setOptionValueRenames((current) => current.filter((rename) => nextKeys.has(rename.key)));
    setOptions(nextOptions);
  };

  const patchFlags = async (payload: Record<string, unknown>, successMsg: string) => {
    if (!product) return;
    const res = await fetch(`/api/admin/store/products/${product.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(payload)
    });
    const body = (await res.json().catch(() => null)) as {
      data?: AdminProductDetail;
      error?: { message?: string };
    } | null;
    if (!res.ok || !body?.data) {
      setFeedback({ tone: 'negative', text: body?.error?.message ?? 'Action failed.' });
      return;
    }
    hydrate(body.data);
    setFeedback({ tone: 'positive', text: successMsg });
  };

  const deleteProduct = async () => {
    if (!product) return;
    try {
      const res = await fetch(`/api/admin/store/products/${product.id}`, { method: 'DELETE', credentials: 'same-origin' });
      const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      if (!res.ok) {
        setFeedback({ tone: 'negative', text: body?.error?.message ?? 'The product could not be deleted.' });
        return;
      }
      setDeletedName(product.name);
    } catch {
      setFeedback({ tone: 'negative', text: 'Could not reach the administration API.' });
    }
  };

  const openVariantModal = (variant: AdminProductVariant | null) => {
    setEditingVariant(variant);
    setVError(null);
    if (variant) {
      setVSku(variant.sku);
      setVOptionsText(serializeOptionPairs(variant.optionValues));
      setVPriceOverride(variant.priceOverride ?? '');
      setVStock(String(variant.stockQuantity));
      setVActive(variant.isActive);
    } else {
      setVSku('');
      setVOptionsText('');
      setVPriceOverride('');
      setVStock('0');
      setVActive(true);
    }
    setVariantModalOpen(true);
  };

  const handleSaveVariant = async (e: FormEvent) => {
    e.preventDefault();
    if (!product) return;
    setVError(null);
    setSavingVariant(true);
    try {
      const optionValues = parseOptionPairs(vOptionsText);
      const isEdit = Boolean(editingVariant);
      const url = isEdit
        ? `/api/admin/store/products/${product.id}/variants/${editingVariant!.id}`
        : `/api/admin/store/products/${product.id}/variants`;
      const payload = isEdit
        ? {
            sku: vSku.trim(),
            optionValues,
            priceOverride: vPriceOverride.trim() === '' ? null : vPriceOverride.trim(),
            isActive: vActive
          }
        : {
            sku: vSku.trim(),
            optionValues,
            priceOverride: vPriceOverride.trim() === '' ? null : vPriceOverride.trim(),
            stockQuantity: Number(vStock) || 0,
            isActive: vActive,
            sortOrder: product.variants.length
          };

      const res = await fetch(url, {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(payload)
      });
      const body = (await res.json().catch(() => null)) as {
        error?: { message?: string; details?: { path?: string; message: string }[] };
      } | null;
      if (!res.ok) {
        const d = body?.error?.details?.[0];
        setVError(d ? `${d.path ? `${d.path}: ` : ''}${d.message}` : body?.error?.message ?? 'Variant save failed.');
        return;
      }
      setVariantModalOpen(false);
      setFeedback({ tone: 'positive', text: isEdit ? 'Variant updated.' : 'Variant created.' });
      await load();
    } catch {
      setVError('Could not reach the administration API.');
    } finally {
      setSavingVariant(false);
    }
  };

  if (loading && !product) {
    return (
      <div className="space-y-6">
        <StoreSubNav />
        <SkeletonLine className="h-24" />
        <SkeletonLine className="h-96" />
      </div>
    );
  }

  if (deletedName) {
    return (
      <div className="space-y-6">
        <StoreSubNav />
        <Panel>
          <div role="status">
            <EmptyState
              icon="check"
              title="Product deleted"
              description={`"${deletedName}" has been permanently deleted.`}
              action={
                <Link href="/admin/store" className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white">
                  Back to products
                </Link>
              }
            />
          </div>
        </Panel>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="space-y-6">
        <StoreSubNav />
        <Panel>
          <EmptyState
            icon="alert"
            title="Product unavailable"
            description={error ?? 'Could not load this product.'}
            action={
              <Link
                href="/admin/store"
                className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white"
              >
                Back to products
              </Link>
            }
          />
        </Panel>
      </div>
    );
  }

  const isArchived = Boolean(product.archivedAt);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <StoreSubNav />
        <Link
          href="/admin/store"
          className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-admin-charcoal hover:text-admin-wine"
        >
          <Icon name="chevron-left" className="h-3.5 w-3.5" />
          Back to catalogue
        </Link>
      </div>

      {/* Sticky so media and variant outcomes stay visible while working further down the page. */}
      <div className="sticky top-20 z-20 empty:hidden">
        <FeedbackBanner feedback={feedback} onDismiss={dismissFeedback} />
      </div>

      {product.hiddenAsDemo && product.isPublished && !isArchived ? (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-amber-700/30 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <p>
            <span className="font-semibold">Customers cannot see this product.</span> It is published, but marked as a demonstration record, which
            the Store always hides.
          </p>
          {canManage ? (
            <button
              type="button"
              onClick={() => void patchFlags({ isDemo: false }, 'This is now a real product and is live in the Store.')}
              className="rounded-sm bg-admin-obsidian px-3 py-2 font-medium text-white hover:bg-admin-charcoal"
            >
              Show it in the Store
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Header bar */}
      <section className="flex flex-col justify-between gap-4 rounded-sm border border-admin-line bg-white px-6 py-5 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            {isArchived ? (
              <StatusPill label="Archived" tone="negative" />
            ) : (
              <StatusPill label={product.isPublished ? 'Published' : 'Draft'} tone={product.isPublished ? 'positive' : 'neutral'} />
            )}
            {product.isDemo ? <StatusPill label="Demo" tone="pending" /> : null}
            <span className="font-mono text-[11px] text-admin-muted">Updated {formatDateTime(product.updatedAt)}</span>
          </div>
          <h2 className="mt-2 font-display text-3xl font-semibold text-admin-obsidian">{product.name}</h2>
          <p className="mt-1 font-mono text-xs text-admin-subtle">/store/{product.slug}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {product.isPublished && !isArchived && !product.hiddenAsDemo ? (
            <Link
              href={`/store/${product.slug}`}
              className="inline-flex items-center gap-1.5 rounded-sm border border-admin-line px-3 py-2 text-xs font-medium text-admin-charcoal hover:bg-admin-linen"
            >
              View live
              <Icon name="external-link" className="h-3.5 w-3.5 text-admin-muted" />
            </Link>
          ) : null}
          {canManage && !isArchived ? (
            <button
              type="button"
              onClick={() =>
                setConfirmState({
                  title: product.isPublished ? 'Unpublish product?' : 'Publish product?',
                  description: product.isPublished
                    ? 'This product will be removed from the public Store immediately.'
                    : product.hiddenAsDemo
                      ? 'This product is marked as a demonstration, so customers will not see it until that mark is removed.'
                      : 'This product will become publicly visible in the Store.',
                  confirmLabel: product.isPublished ? 'Unpublish' : 'Publish',
                  onConfirm: () =>
                    patchFlags(
                      { isPublished: !product.isPublished },
                      product.isPublished ? 'Product unpublished.' : 'Product published.'
                    )
                })
              }
              className="rounded-sm border border-admin-line bg-admin-linen/60 px-3.5 py-2 text-xs font-medium text-admin-obsidian hover:bg-admin-linen"
            >
              {product.isPublished ? 'Unpublish' : 'Publish'}
            </button>
          ) : null}
          {canManage ? (
            <button
              type="button"
              onClick={() =>
                setConfirmState({
                  title: isArchived ? 'Restore product?' : 'Archive product?',
                  description: isArchived
                    ? 'This product will be restored as a Draft.'
                    : 'Archiving unpublishes the product while preserving all variants and order history.',
                  confirmLabel: isArchived ? 'Restore' : 'Archive',
                  destructive: !isArchived,
                  onConfirm: () =>
                    patchFlags(
                      { archived: !isArchived },
                      isArchived ? 'Product restored as draft.' : 'Product archived.'
                    )
                })
              }
              className={`rounded-sm border px-3.5 py-2 text-xs font-medium ${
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
              onClick={() =>
                setConfirmState({
                  title: 'Delete product permanently?',
                  description: `"${product.name}" and its variants, images and stock history will be deleted, and it will be removed from any customer's basket. This cannot be undone. A product that is part of past orders cannot be deleted, only archived.`,
                  confirmLabel: 'Delete permanently',
                  destructive: true,
                  onConfirm: deleteProduct
                })
              }
              className="rounded-sm border border-admin-wine/30 px-3.5 py-2 text-xs font-medium text-admin-wine hover:bg-admin-wine/5"
            >
              Delete
            </button>
          ) : null}
        </div>
      </section>

      <div className="grid min-w-0 gap-6 xl:grid-cols-[1.45fr_1fr]">
        {/* Product details form */}
        <Panel kicker="Metadata" title="Product details">
          <form onSubmit={handleSaveProduct} className="space-y-4 p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="ep-name" className="block text-xs font-medium text-admin-charcoal">
                  Product name
                </label>
                <input
                  id="ep-name"
                  disabled={!canManage}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-sm text-admin-obsidian disabled:bg-admin-linen/50 focus:border-admin-obsidian focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="ep-slug" className="block text-xs font-medium text-admin-charcoal">
                  Slug
                </label>
                <input
                  id="ep-slug"
                  disabled={!canManage}
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 font-mono text-xs text-admin-obsidian disabled:bg-admin-linen/50 focus:border-admin-obsidian focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="ep-cat" className="block text-xs font-medium text-admin-charcoal">
                  Category
                </label>
                <select
                  id="ep-cat"
                  disabled={!canManage}
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="mt-1 w-full rounded-sm border border-admin-line bg-white px-3 py-2 text-xs text-admin-obsidian disabled:bg-admin-linen/50"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="ep-cur" className="block text-xs font-medium text-admin-charcoal">
                  Currency
                </label>
                <input
                  id="ep-cur"
                  disabled={!canManage}
                  maxLength={3}
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                  aria-describedby="ep-cur-note"
                  className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 font-mono text-xs text-admin-obsidian disabled:bg-admin-linen/50"
                />
                {product.currencyIsValid ? (
                  <p id="ep-cur-note" className="mt-1 text-[11px] text-admin-muted">ISO 4217 code, for example GHS or USD.</p>
                ) : (
                  <p id="ep-cur-note" className="mt-1 text-[11px] text-admin-wine">
                    {product.currency} is not a current ISO 4217 code. Correct it before publishing.
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="ep-price" className="block text-xs font-medium text-admin-charcoal">
                  Base price
                </label>
                <input
                  id="ep-price"
                  disabled={!canManage}
                  value={basePrice}
                  onChange={(e) => setBasePrice(e.target.value)}
                  className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 font-mono text-xs text-admin-obsidian disabled:bg-admin-linen/50"
                />
              </div>
            </div>

            <div>
              <label htmlFor="ep-short" className="block text-xs font-medium text-admin-charcoal">
                Short description
              </label>
              <input
                id="ep-short"
                disabled={!canManage}
                value={shortDesc}
                onChange={(e) => setShortDesc(e.target.value)}
                className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-xs text-admin-obsidian disabled:bg-admin-linen/50"
              />
            </div>

            <div>
              <label htmlFor="ep-desc" className="block text-xs font-medium text-admin-charcoal">
                Full description
              </label>
              <textarea
                id="ep-desc"
                rows={4}
                disabled={!canManage}
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-xs text-admin-obsidian disabled:bg-admin-linen/50"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="ep-spec" className="block text-xs font-medium text-admin-charcoal">
                  Highlight spec
                </label>
                <input
                  id="ep-spec"
                  disabled={!canManage}
                  value={highlightSpec}
                  onChange={(e) => setHighlightSpec(e.target.value)}
                  className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-xs text-admin-obsidian disabled:bg-admin-linen/50"
                />
              </div>
              <div>
                <label htmlFor="ep-care" className="block text-xs font-medium text-admin-charcoal">
                  Care notes
                </label>
                <input
                  id="ep-care"
                  disabled={!canManage}
                  value={careNotes}
                  onChange={(e) => setCareNotes(e.target.value)}
                  className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-xs text-admin-obsidian disabled:bg-admin-linen/50"
                />
              </div>
            </div>

            <div>
              <label htmlFor="ep-edit" className="block text-xs font-medium text-admin-charcoal">
                Editorial note
              </label>
              <input
                id="ep-edit"
                disabled={!canManage}
                value={editorialNote}
                onChange={(e) => setEditorialNote(e.target.value)}
                className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-xs text-admin-obsidian disabled:bg-admin-linen/50"
              />
            </div>

            <ProductAttributesEditor
              specifications={specifications}
              options={options}
              disabled={!canManage}
              onSpecificationsChange={setSpecifications}
              onOptionsChange={handleOptionsChange}
              onOptionValueRename={recordOptionValueRename}
            />

            <div className="flex flex-wrap items-center gap-6 pt-1">
              <label className="flex items-center gap-2 text-xs text-admin-charcoal">
                <input
                  type="checkbox"
                  disabled={!canManage}
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                  className="h-3.5 w-3.5 accent-admin-obsidian"
                />
                Featured in Store
              </label>
              <label className="flex items-center gap-2 text-xs text-admin-charcoal">
                <input
                  type="checkbox"
                  disabled={!canManage}
                  checked={isDemo}
                  onChange={(e) => setIsDemo(e.target.checked)}
                  className="h-3.5 w-3.5 accent-admin-obsidian"
                />
                Demonstration record (never shown to customers on the live Store)
              </label>
            </div>

            {canManage ? (
              <div className="flex justify-end border-t border-admin-line pt-4">
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white hover:bg-admin-charcoal disabled:opacity-60"
                >
                  {savingProduct ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            ) : null}
          </form>
        </Panel>

        {/* Product images */}
        <ProductImageManager
          basePath={`/api/admin/store/products/${product.id}`}
          images={product.images}
          canManage={canManage}
          onChanged={refreshImages}
          onFeedback={setFeedback}
        />
      </div>

      {/* Variants table */}
      <Panel
        kicker="SKUs & Pricing"
        title={`Variants (${product.variants.length})`}
        action={
          <div className="flex items-center gap-2">
            <Link
              href={`/admin/store/inventory?q=${encodeURIComponent(product.slug)}`}
              className="rounded-sm border border-admin-line px-3 py-1.5 text-xs font-medium text-admin-charcoal hover:bg-admin-linen"
            >
              Adjust stock in Inventory
            </Link>
            {canManage ? (
              <button
                type="button"
                onClick={() => openVariantModal(null)}
                className="inline-flex items-center gap-1.5 rounded-sm bg-admin-obsidian px-3 py-1.5 text-xs font-medium text-white hover:bg-admin-charcoal"
              >
                <Icon name="plus" className="h-3.5 w-3.5" />
                Add variant
              </button>
            ) : null}
          </div>
        }
      >
        {product.variants.length === 0 ? (
          <EmptyState
            icon="bag"
            title="No variants configured"
            description="Products need at least one active variant before customers can select or purchase them."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[660px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-admin-line bg-admin-linen/45 font-mono text-[10px] uppercase tracking-[0.15em] text-admin-muted">
                  <th className="px-5 py-3 font-medium">SKU</th>
                  <th className="px-3 py-3 font-medium">Options</th>
                  <th className="px-3 py-3 text-right font-medium">Price</th>
                  <th className="px-3 py-3 text-right font-medium">Stock</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  {canManage ? <th className="px-5 py-3 text-right font-medium">Actions</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-admin-line">
                {product.variants.map((v) => (
                  <tr key={v.id} className="hover:bg-admin-linen/25">
                    <td className="whitespace-nowrap px-5 py-3 font-mono font-medium text-admin-obsidian">{v.sku}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-admin-charcoal">{formatOptionValues(v.optionValues)}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums text-admin-obsidian">
                      {formatMoney(v.effectivePrice, product.currency)}
                      {v.priceOverride !== null ? (
                        <span className="ml-1.5 font-mono text-[9px] uppercase text-admin-muted">override</span>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums text-admin-charcoal">
                      {v.stockQuantity}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <StatusPill
                        label={v.isActive ? 'Active' : 'Inactive'}
                        tone={v.isActive ? 'positive' : 'neutral'}
                      />
                    </td>
                    {canManage ? (
                      <td className="whitespace-nowrap px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openVariantModal(v)}
                          className="rounded-sm border border-admin-line px-2.5 py-1 text-[11px] font-medium text-admin-obsidian hover:bg-admin-linen"
                        >
                          Edit
                        </button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {/* Variant Modal */}
      {variantModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-admin-obsidian/55 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="variant-modal-title"
        >
          <div className="w-full max-w-md rounded-sm border border-admin-line bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-admin-line pb-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-admin-wine">Product Variant</p>
                <h3 id="variant-modal-title" className="mt-1 font-display text-2xl font-semibold text-admin-obsidian">
                  {editingVariant ? 'Edit variant' : 'Add variant'}
                </h3>
              </div>
              <button type="button" onClick={() => setVariantModalOpen(false)} aria-label="Close" className="p-1 text-admin-muted">
                <Icon name="close" className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveVariant} className="mt-4 space-y-4">
              {vError ? (
                <div role="alert" className="rounded-sm border border-admin-wine/30 bg-admin-wine/5 px-3 py-2 text-xs text-admin-wine">
                  {vError}
                </div>
              ) : null}
              <div>
                <label htmlFor="v-sku" className="block text-xs font-medium text-admin-charcoal">
                  SKU *
                </label>
                <input
                  id="v-sku"
                  required
                  value={vSku}
                  onChange={(e) => setVSku(e.target.value)}
                  className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 font-mono text-xs text-admin-obsidian"
                />
              </div>
              <div>
                <label htmlFor="v-opts" className="block text-xs font-medium text-admin-charcoal">
                  Option values (one <span className="font-mono">key=value</span> per line)
                </label>
                <textarea
                  id="v-opts"
                  rows={3}
                  value={vOptionsText}
                  onChange={(e) => setVOptionsText(e.target.value)}
                  placeholder={'size=M\ncolour=Ivory'}
                  className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 font-mono text-xs text-admin-obsidian"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="v-price" className="block text-xs font-medium text-admin-charcoal">
                    Price override ({product.currency})
                  </label>
                  <input
                    id="v-price"
                    inputMode="decimal"
                    value={vPriceOverride}
                    onChange={(e) => setVPriceOverride(e.target.value)}
                    placeholder="Use base price"
                    className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 font-mono text-xs text-admin-obsidian"
                  />
                </div>
                {!editingVariant ? (
                  <div>
                    <label htmlFor="v-stock" className="block text-xs font-medium text-admin-charcoal">
                      Initial stock
                    </label>
                    <input
                      id="v-stock"
                      type="number"
                      min={0}
                      value={vStock}
                      onChange={(e) => setVStock(e.target.value)}
                      className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 font-mono text-xs text-admin-obsidian"
                    />
                  </div>
                ) : null}
              </div>
              <label className="flex items-center gap-2 text-xs text-admin-charcoal">
                <input
                  type="checkbox"
                  checked={vActive}
                  onChange={(e) => setVActive(e.target.checked)}
                  className="h-3.5 w-3.5 accent-admin-obsidian"
                />
                Variant is active &amp; selectable
              </label>

              <div className="flex justify-end gap-3 border-t border-admin-line pt-4">
                <button
                  type="button"
                  onClick={() => setVariantModalOpen(false)}
                  className="rounded-sm border border-admin-line px-4 py-2 text-xs font-medium text-admin-charcoal hover:bg-admin-linen"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingVariant}
                  className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white hover:bg-admin-charcoal disabled:opacity-60"
                >
                  {savingVariant ? 'Saving…' : editingVariant ? 'Save variant' : 'Create variant'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title ?? ''}
        description={confirmState?.description ?? ''}
        confirmLabel={confirmState?.confirmLabel ?? 'Confirm'}
        destructive={confirmState?.destructive}
        busy={confirmBusy}
        onCancel={() => setConfirmState(null)}
        onConfirm={async () => {
          if (!confirmState) return;
          setConfirmBusy(true);
          try {
            await confirmState.onConfirm();
          } finally {
            setConfirmBusy(false);
            setConfirmState(null);
          }
        }}
      />
    </div>
  );
}
