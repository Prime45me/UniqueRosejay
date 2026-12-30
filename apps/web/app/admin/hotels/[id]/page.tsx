'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { FeedbackBanner } from '@/components/admin/AdminDialog';
import { ConfirmDialog, EmptyState, Panel, SkeletonLine, StatusPill } from '@/components/admin/AdminPrimitives';
import { useAdmin } from '@/components/admin/AdminProvider';
import { ProductImageManager } from '@/components/admin/ProductImageManager';
import { RoomTypeManager } from '@/components/admin/RoomTypeManager';
import { adminSend, useAdminResource } from '@/components/admin/useAdminResource';
import { linesToList } from '@/lib/admin/format';
import type { AdminHotelDetail } from '@/lib/admin/types';

const inputClass =
  'mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none disabled:bg-admin-linen/50';
const labelClass = 'block text-xs font-medium text-admin-charcoal';

const toForm = (hotel: AdminHotelDetail) => ({
  name: hotel.name,
  slug: hotel.slug,
  location: hotel.location ?? '',
  summary: hotel.summary ?? '',
  description: hotel.description ?? '',
  facilities: hotel.facilities.join('\n'),
  sortOrder: String(hotel.sortOrder)
});
type Form = ReturnType<typeof toForm>;

export default function AdminHotelPage() {
  const id = String(useParams<{ id: string }>().id ?? '');
  const canManage = useAdmin().hasPermission('hotels:manage');
  const loaded = useAdminResource<AdminHotelDetail>(`/hotels/${encodeURIComponent(id)}`);
  const [hotel, setHotel] = useState<AdminHotelDetail | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'positive' | 'negative'; text: string } | null>(null);
  const dismiss = useCallback(() => setFeedback(null), []);

  // Text being edited is kept when photographs or categories change.
  useEffect(() => {
    if (!loaded.data) return;
    setHotel(loaded.data);
    setForm((current) => current ?? toForm(loaded.data!));
  }, [loaded.data]);

  if (loaded.error && !hotel) {
    return (
      <Panel>
        <EmptyState icon="alert" title="Hotel unavailable" description={loaded.error} />
      </Panel>
    );
  }
  if (!hotel || !form) {
    return (
      <div className="space-y-4">
        <SkeletonLine className="h-20" />
        <SkeletonLine className="h-64" />
      </div>
    );
  }

  const dirty = JSON.stringify(form) !== JSON.stringify(toForm(hotel));
  const missing = (['location', 'summary', 'description'] as const).filter((field) => !hotel[field]);
  const field = (name: keyof Form) => ({
    value: form[name],
    disabled: !canManage || saving,
    onChange: (event: { target: { value: string } }) => {
      const { value } = event.target;
      setForm((current) => (current ? { ...current, [name]: value } : current));
    },
    className: inputClass
  });

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    const { data, error } = await adminSend<AdminHotelDetail>('PATCH', `/hotels/${id}`, {
      name: form.name,
      slug: form.slug,
      location: form.location,
      summary: form.summary,
      description: form.description,
      facilities: linesToList(form.facilities),
      sortOrder: Number(form.sortOrder || 0)
    });
    setSaving(false);
    if (data) {
      setHotel(data);
      setForm(toForm(data));
    }
    setFeedback(data ? { tone: 'positive', text: 'Hotel details saved.' } : { tone: 'negative', text: error! });
  };

  const togglePublished = async () => {
    setSaving(true);
    const { data, error } = await adminSend<AdminHotelDetail>('PATCH', `/hotels/${id}`, { isPublished: !hotel.isPublished });
    setSaving(false);
    setConfirming(false);
    if (data) setHotel(data);
    setFeedback(
      data
        ? { tone: 'positive', text: data.isPublished ? 'The hotel is now on the public Hotels page.' : 'The hotel is no longer public.' }
        : { tone: 'negative', text: error! }
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <Link href="/admin/hotels" className="text-xs text-admin-muted hover:text-admin-obsidian">
            ← All hotels
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h2 className="break-words font-display text-3xl font-semibold text-admin-obsidian">{hotel.name}</h2>
            <StatusPill label={hotel.isPublished ? 'Published' : 'Draft'} tone={hotel.isPublished ? 'positive' : 'neutral'} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {hotel.isPublished ? (
            <Link href={`/hotels/${hotel.slug}`} className="rounded-sm border border-admin-line bg-white px-4 py-2 text-xs font-medium text-admin-charcoal hover:bg-admin-linen">
              View public page
            </Link>
          ) : null}
          {canManage ? (
            <button
              type="button"
              disabled={saving || (!hotel.isPublished && (dirty || missing.length > 0))}
              onClick={() => setConfirming(true)}
              className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white hover:bg-admin-charcoal disabled:opacity-50"
            >
              {hotel.isPublished ? 'Unpublish' : 'Publish'}
            </button>
          ) : null}
        </div>
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={dismiss} />
      {!canManage ? <p className="text-xs text-admin-muted">This account has read-only access to Hotels.</p> : null}
      {canManage && !hotel.isPublished && (missing.length > 0 || dirty) ? (
        <p className="rounded-sm border border-amber-700/20 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          {missing.length ? `Before publishing, save a ${missing.join(', ')}.` : 'Save your changes before publishing.'}
        </p>
      ) : null}
      <p className="text-xs text-admin-muted">
        Reservation requests are {hotel.reservationsOpen ? 'open for published hotels.' : 'closed. Guests can send an enquiry until URJ approves its reservation rules.'}
      </p>

      <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="min-w-0 space-y-6">
          <Panel kicker="Listing" title="Hotel details">
            <form onSubmit={save} className="space-y-4 p-5">
              <p className="text-xs leading-relaxed text-admin-muted">Enter only facts URJ has verified. Do not state prices or availability here.</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={labelClass}>
                  Name *
                  <input required minLength={2} maxLength={160} {...field('name')} />
                </label>
                <label className={labelClass}>
                  Page address (slug) *
                  <input required maxLength={120} {...field('slug')} />
                </label>
              </div>
              <label className={labelClass}>
                Location
                <input maxLength={200} {...field('location')} />
              </label>
              <label className={labelClass}>
                Summary
                <textarea rows={2} maxLength={400} {...field('summary')} />
                <span className="mt-1 block font-normal text-admin-subtle">Shown on the hotel card and in search results.</span>
              </label>
              <label className={labelClass}>
                Description
                <textarea rows={7} maxLength={5000} {...field('description')} />
              </label>
              <label className={labelClass}>
                Verified facilities, one per line
                <textarea rows={4} {...field('facilities')} />
              </label>
              <label className={`${labelClass} sm:max-w-[180px]`}>
                Display order
                <input type="number" min={0} max={9999} step={1} {...field('sortOrder')} />
              </label>
              {canManage ? (
                <button type="submit" disabled={saving || !dirty} className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white hover:bg-admin-charcoal disabled:opacity-50">
                  {saving ? 'Saving…' : 'Save details'}
                </button>
              ) : null}
            </form>
          </Panel>
          <RoomTypeManager
            hotel={hotel}
            canManage={canManage}
            onSaved={(next, text) => {
              setHotel(next);
              setFeedback({ tone: 'positive', text });
            }}
          />
        </div>
        <ProductImageManager basePath={`/api/admin/hotels/${hotel.id}`} images={hotel.images} canManage={canManage} subject="hotel" onChanged={loaded.reload} onFeedback={setFeedback} />
      </div>

      <ConfirmDialog
        open={confirming}
        title={hotel.isPublished ? 'Unpublish this hotel?' : 'Publish this hotel?'}
        description={
          hotel.isPublished
            ? 'It leaves the public website and takes no new requests. Its details and existing requests are kept.'
            : `Everyone will see its details${hotel.reservationsOpen ? ' and can send reservation requests' : ''}. Confirm that URJ has verified them.`
        }
        confirmLabel={hotel.isPublished ? 'Unpublish' : 'Publish'}
        destructive={hotel.isPublished}
        busy={saving}
        onConfirm={() => void togglePublished()}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}
