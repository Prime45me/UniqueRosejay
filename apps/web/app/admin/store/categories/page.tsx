'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { EmptyState, Panel, SkeletonLine, StatusPill } from '@/components/admin/AdminPrimitives';
import { StoreSubNav } from '@/components/admin/StoreSubNav';
import { useAdmin } from '@/components/admin/AdminProvider';
import type { AdminCategoryTreeNode } from '@/lib/admin/types';

type CategoryForm = {
  id: string | null;
  parentId: string;
  name: string;
  slug: string;
  description: string;
  presentationMode: AdminCategoryTreeNode['presentationMode'];
  imageSrc: string;
  imageAlt: string;
};

const EMPTY_FORM: CategoryForm = {
  id: null,
  parentId: '',
  name: '',
  slug: '',
  description: '',
  presentationMode: 'general',
  imageSrc: '',
  imageAlt: ''
};

const fieldClass = 'mt-1 w-full rounded-sm border border-admin-line bg-white px-3 py-2 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none';

export default function AdminStoreCategoriesPage() {
  const { hasPermission } = useAdmin();
  const canManage = hasPermission('store:manage');
  const [groups, setGroups] = useState<AdminCategoryTreeNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'positive' | 'negative'; message: string } | null>(null);
  const [form, setForm] = useState<CategoryForm | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/admin/store/categories/tree', { credentials: 'same-origin', cache: 'no-store' });
      const body = await response.json().catch(() => null) as { data?: AdminCategoryTreeNode[]; error?: { message?: string } } | null;
      if (!response.ok || !body?.data) {
        setError(body?.error?.message ?? 'Unable to load categories.');
        return;
      }
      setGroups(body.data);
    } catch {
      setError('Could not reach the administration API.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const openNew = (parentId = '') => {
    setFeedback(null);
    setForm({ ...EMPTY_FORM, parentId });
  };

  const openEdit = (category: AdminCategoryTreeNode | AdminCategoryTreeNode['children'][number]) => {
    setFeedback(null);
    setForm({
      id: category.id,
      parentId: category.parentId ?? '',
      name: category.name,
      slug: category.slug,
      description: category.description,
      presentationMode: category.presentationMode,
      imageSrc: category.imageSrc ?? '',
      imageAlt: category.imageAlt ?? ''
    });
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!form) return;
    setSaving(true);
    setFeedback(null);
    try {
      const isEdit = Boolean(form.id);
      const payload = {
        parentId: form.parentId || null,
        name: form.name.trim(),
        slug: form.slug.trim(),
        description: form.description.trim(),
        presentationMode: form.presentationMode,
        imageSrc: form.imageSrc.trim() || null,
        imageAlt: form.imageAlt.trim() || null
      };
      const response = await fetch(isEdit ? `/api/admin/store/categories/${form.id}` : '/api/admin/store/categories', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(payload)
      });
      const body = await response.json().catch(() => null) as { data?: unknown; error?: { message?: string; details?: { path?: string; message: string }[] } } | null;
      if (!response.ok || !body?.data) {
        const detail = body?.error?.details?.[0];
        setFeedback({ tone: 'negative', message: detail ? `${detail.path ? `${detail.path}: ` : ''}${detail.message}` : body?.error?.message ?? 'Could not save category.' });
        return;
      }
      setForm(null);
      setFeedback({ tone: 'positive', message: isEdit ? 'Category changes saved.' : 'Category created.' });
      await load();
    } catch {
      setFeedback({ tone: 'negative', message: 'Could not reach the administration API.' });
    } finally {
      setSaving(false);
    }
  };

  const patchCategory = async (category: AdminCategoryTreeNode | AdminCategoryTreeNode['children'][number], payload: Record<string, unknown>, success: string) => {
    setFeedback(null);
    try {
      const response = await fetch(`/api/admin/store/categories/${category.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(payload)
      });
      const body = await response.json().catch(() => null) as { error?: { message?: string; details?: { message: string }[] } } | null;
      if (!response.ok) {
        setFeedback({ tone: 'negative', message: body?.error?.details?.[0]?.message ?? body?.error?.message ?? 'Category update failed.' });
        return;
      }
      setFeedback({ tone: 'positive', message: success });
      await load();
    } catch {
      setFeedback({ tone: 'negative', message: 'Could not reach the administration API.' });
    }
  };

  const move = async (siblings: Array<{ id: string }>, index: number, offset: -1 | 1, parentId: string | null) => {
    const target = index + offset;
    if (target < 0 || target >= siblings.length) return;
    const ordered = siblings.map((item) => item.id);
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    setFeedback(null);
    try {
      const response = await fetch('/api/admin/store/categories/order', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ parentId, categoryIds: ordered })
      });
      const body = await response.json().catch(() => null) as { data?: AdminCategoryTreeNode[]; error?: { message?: string } } | null;
      if (!response.ok || !body?.data) {
        setFeedback({ tone: 'negative', message: body?.error?.message ?? 'Could not reorder categories.' });
        return;
      }
      setGroups(body.data);
      setFeedback({ tone: 'positive', message: 'Category order saved.' });
    } catch {
      setFeedback({ tone: 'negative', message: 'Could not reach the administration API.' });
    }
  };

  const renderCategory = (
    category: AdminCategoryTreeNode | AdminCategoryTreeNode['children'][number],
    siblings: Array<{ id: string }>,
    index: number,
    parentId: string | null
  ) => (
    <div key={category.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-admin-obsidian">{category.name}</span>
          <StatusPill label={category.isActive ? 'Active' : 'Inactive'} tone={category.isActive ? 'positive' : 'neutral'} />
          <span className="font-mono text-[10px] text-admin-subtle">{category.slug}</span>
        </div>
        <p className="mt-1 text-[11px] text-admin-muted">
          {category.presentationMode} · {category.productCount} product{category.productCount === 1 ? '' : 's'}
          {'publishedProductCount' in category ? ` · ${category.publishedProductCount} published` : ''}
          {'childCount' in category ? ` · ${category.childCount} subcategories` : ''}
        </p>
        {category.description ? <p className="mt-1 break-words text-xs text-admin-charcoal">{category.description}</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {canManage ? (
          <>
            <button type="button" className="rounded-sm border border-admin-line px-2.5 py-1.5 text-[11px] hover:bg-admin-linen disabled:opacity-40" disabled={index === 0} onClick={() => void move(siblings, index, -1, parentId)} aria-label={`Move ${category.name} up`}>↑</button>
            <button type="button" className="rounded-sm border border-admin-line px-2.5 py-1.5 text-[11px] hover:bg-admin-linen disabled:opacity-40" disabled={index === siblings.length - 1} onClick={() => void move(siblings, index, 1, parentId)} aria-label={`Move ${category.name} down`}>↓</button>
            <button type="button" aria-label={`Edit ${category.name}`} onClick={() => openEdit(category)} className="rounded-sm border border-admin-line px-3 py-1.5 text-[11px] font-medium hover:bg-admin-linen">Edit</button>
            <button type="button" aria-label={`${category.isActive ? 'Deactivate' : 'Activate'} ${category.name}`} onClick={() => void patchCategory(category, { isActive: !category.isActive }, category.isActive ? 'Category deactivated.' : 'Category activated.')} className="rounded-sm border border-admin-line px-3 py-1.5 text-[11px] font-medium hover:bg-admin-linen">
              {category.isActive ? 'Deactivate' : 'Activate'}
            </button>
            {'children' in category ? <button type="button" onClick={() => openNew(category.id)} className="rounded-sm bg-admin-obsidian px-3 py-1.5 text-[11px] font-medium text-white hover:bg-admin-charcoal">Add subcategory</button> : null}
          </>
        ) : null}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <StoreSubNav />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-admin-muted">Store catalogue</p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-admin-obsidian">Categories</h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-admin-muted">Organize shoppable categories under top-level groups. Existing product and order records are preserved.</p>
        </div>
        {canManage ? <button type="button" onClick={() => openNew()} className="rounded-sm bg-admin-obsidian px-4 py-2.5 text-xs font-medium text-white hover:bg-admin-charcoal">New group</button> : null}
      </div>

      {!canManage ? <div className="rounded-sm border border-admin-line bg-white px-4 py-3 text-xs text-admin-muted">Read-only access. Category management requires Super Administrator permission.</div> : null}

      {feedback ? <div role={feedback.tone === 'negative' ? 'alert' : 'status'} className={`rounded-sm border px-4 py-3 text-xs ${feedback.tone === 'positive' ? 'border-emerald-700/20 bg-emerald-50 text-emerald-900' : 'border-admin-wine/30 bg-admin-wine/5 text-admin-wine'}`}>{feedback.message}</div> : null}

      {loading ? <div className="space-y-3"><SkeletonLine className="h-24" /><SkeletonLine className="h-24" /></div> : error ? (
        <Panel><EmptyState icon="alert" title="Categories unavailable" description={error} action={<button type="button" onClick={() => void load()} className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white">Retry</button>} /></Panel>
      ) : groups.length === 0 ? <Panel><EmptyState icon="building" title="No categories yet" description="Create a top-level group to begin organizing the catalogue." /></Panel> : (
        <div className="space-y-4">
          {groups.map((group, groupIndex) => (
            <Panel key={group.id} title={group.name}>
              <div className="divide-y divide-admin-line">
                {renderCategory(group, groups, groupIndex, null)}
                {group.children.length ? (
                  <div className="divide-y divide-admin-line border-t border-admin-line bg-admin-linen/20 pl-3 sm:pl-6">
                    {group.children.map((category, index) => renderCategory(category, group.children, index, group.id))}
                  </div>
                ) : <p className="border-t border-admin-line px-4 py-4 text-xs text-admin-subtle">No subcategories in this group.</p>}
              </div>
            </Panel>
          ))}
        </div>
      )}

      {form ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-admin-obsidian/55 p-3 sm:p-5" role="dialog" aria-modal="true" aria-labelledby="category-form-title">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-sm border border-admin-line bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-4 border-b border-admin-line pb-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-admin-wine">Store catalogue</p>
                <h2 id="category-form-title" className="mt-1 font-display text-2xl font-semibold text-admin-obsidian">{form.id ? 'Edit category' : form.parentId ? 'New subcategory' : 'New group'}</h2>
              </div>
              <button type="button" onClick={() => setForm(null)} className="rounded-sm border border-admin-line px-3 py-1.5 text-xs">Close</button>
            </div>
            <form onSubmit={save} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-xs font-medium text-admin-charcoal">Name
                  <input required minLength={2} maxLength={120} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className={fieldClass} />
                </label>
                <label className="text-xs font-medium text-admin-charcoal">URL slug
                  <input required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={120} value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value })} placeholder="lowercase-with-hyphens" className={`${fieldClass} font-mono`} />
                </label>
              </div>
              <label className="block text-xs font-medium text-admin-charcoal">Parent group
                <select value={form.parentId} onChange={(event) => setForm({ ...form, parentId: event.target.value })} className={fieldClass}>
                  <option value="">Top-level group</option>
                  {groups.filter((group) => group.id !== form.id).map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
                </select>
                <span className="mt-1 block font-normal text-[11px] text-admin-muted">Choose a group for a shoppable subcategory, or leave this empty to create a group.</span>
              </label>
              <label className="block text-xs font-medium text-admin-charcoal">Description
                <textarea maxLength={500} rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className={fieldClass} />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-xs font-medium text-admin-charcoal">Store presentation
                  <select value={form.presentationMode} onChange={(event) => setForm({ ...form, presentationMode: event.target.value as CategoryForm['presentationMode'] })} className={fieldClass}>
                    <option value="general">General</option><option value="fashion">Fashion</option><option value="beauty">Beauty</option><option value="appliance">Appliance</option>
                  </select>
                </label>
                <label className="text-xs font-medium text-admin-charcoal">Image path (optional)
                  <input value={form.imageSrc} onChange={(event) => setForm({ ...form, imageSrc: event.target.value })} placeholder="/images/urj/example.jpg" className={`${fieldClass} font-mono`} />
                </label>
              </div>
              <label className="block text-xs font-medium text-admin-charcoal">Image alt text
                <input maxLength={300} value={form.imageAlt} onChange={(event) => setForm({ ...form, imageAlt: event.target.value })} className={fieldClass} />
              </label>
              <div className="flex flex-wrap justify-end gap-2 border-t border-admin-line pt-4">
                <button type="button" onClick={() => setForm(null)} className="rounded-sm border border-admin-line px-4 py-2 text-xs">Cancel</button>
                <button type="submit" disabled={saving} className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white disabled:opacity-60">{saving ? 'Saving…' : form.id ? 'Save category' : 'Create category'}</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
