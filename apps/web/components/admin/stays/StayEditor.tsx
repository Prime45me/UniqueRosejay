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
import { ADMIN_STAYS } from '@/lib/admin/stays';
import type { AdminApartmentDetail, AdminHotelDetail } from '@/lib/admin/types';
import type { StayDivision } from '@/lib/stays/types';

const inputClass =
  'mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none disabled:bg-admin-linen/50';
const labelClass = 'block text-xs font-medium text-admin-charcoal';

type Detail = AdminHotelDetail | AdminApartmentDetail;
const isHotel = (listing: Detail): listing is AdminHotelDetail => 'roomTypes' in listing;

/** Empty means that URJ has not verified the detail yet. */
const numberText = (value: number | null) => (value === null ? '' : String(value));
const toNumber = (text: string) => (text.trim() ? Number(text) : null);

const toForm = (listing: Detail) => ({
  name: listing.name,
  slug: listing.slug,
  location: listing.location ?? '',
  summary: listing.summary ?? '',
  description: listing.description ?? '',
  facilities: listing.facilities.join('\n'),
  sortOrder: String(listing.sortOrder),
  apartmentType: isHotel(listing) ? '' : (listing.apartmentType ?? ''),
  bedrooms: isHotel(listing) ? '' : numberText(listing.bedrooms),
  bathrooms: isHotel(listing) ? '' : numberText(listing.bathrooms),
  maxGuests: isHotel(listing) ? '' : numberText(listing.maxGuests),
  otherDetails: isHotel(listing) ? '' : (listing.otherDetails ?? '')
});
type Form = ReturnType<typeof toForm>;

/** Editor of one hotel or apartment: details, photographs, publishing and, for a hotel, its categories. */
export function StayEditor({ division }: { division: StayDivision }) {
  const { name: divisionName, label, noun, path, publicPath, api, manage } = ADMIN_STAYS[division];
  const id = String(useParams<{ id: string }>().id ?? '');
  const canManage = useAdmin().hasPermission(manage);
  const loaded = useAdminResource<Detail>(`${api}/${encodeURIComponent(id)}`);
  const [listing, setListing] = useState<Detail | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'positive' | 'negative'; text: string } | null>(null);
  const dismiss = useCallback(() => setFeedback(null), []);

  // Text being edited is kept when photographs or categories change.
  useEffect(() => {
    if (!loaded.data) return;
    setListing(loaded.data);
    setForm((current) => current ?? toForm(loaded.data!));
  }, [loaded.data]);

  if (loaded.error && !listing) {
    return (
      <Panel>
        <EmptyState icon="alert" title={`${label} unavailable`} description={loaded.error} />
      </Panel>
    );
  }
  if (!listing || !form) {
    return (
      <div className="space-y-4">
        <SkeletonLine className="h-20" />
        <SkeletonLine className="h-64" />
      </div>
    );
  }

  const dirty = JSON.stringify(form) !== JSON.stringify(toForm(listing));
  const missing = (['location', 'summary', 'description'] as const).filter((field) => !listing[field]);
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
    const { data, error } = await adminSend<Detail>('PATCH', `${api}/${id}`, {
      name: form.name,
      slug: form.slug,
      location: form.location,
      summary: form.summary,
      description: form.description,
      facilities: linesToList(form.facilities),
      sortOrder: Number(form.sortOrder || 0),
      ...(division === 'apartment'
        ? {
            apartmentType: form.apartmentType,
            bedrooms: toNumber(form.bedrooms),
            bathrooms: toNumber(form.bathrooms),
            maxGuests: toNumber(form.maxGuests),
            otherDetails: form.otherDetails
          }
        : {})
    });
    setSaving(false);
    if (data) {
      setListing(data);
      setForm(toForm(data));
    }
    setFeedback(data ? { tone: 'positive', text: `${label} details saved.` } : { tone: 'negative', text: error! });
  };

  const togglePublished = async () => {
    setSaving(true);
    const { data, error } = await adminSend<Detail>('PATCH', `${api}/${id}`, { isPublished: !listing.isPublished });
    setSaving(false);
    setConfirming(false);
    if (data) setListing(data);
    setFeedback(
      data
        ? { tone: 'positive', text: data.isPublished ? `The ${noun} is now on the public ${divisionName} page.` : `The ${noun} is no longer public.` }
        : { tone: 'negative', text: error! }
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <Link href={path} className="text-xs text-admin-muted hover:text-admin-obsidian">
            ← All {noun}s
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h2 className="break-words font-display text-3xl font-semibold text-admin-obsidian">{listing.name}</h2>
            <StatusPill label={listing.isPublished ? 'Published' : 'Draft'} tone={listing.isPublished ? 'positive' : 'neutral'} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {listing.isPublished ? (
            <Link href={`${publicPath}/${listing.slug}`} className="rounded-sm border border-admin-line bg-white px-4 py-2 text-xs font-medium text-admin-charcoal hover:bg-admin-linen">
              View public page
            </Link>
          ) : null}
          {canManage ? (
            <button
              type="button"
              disabled={saving || (!listing.isPublished && (dirty || missing.length > 0))}
              onClick={() => setConfirming(true)}
              className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white hover:bg-admin-charcoal disabled:opacity-50"
            >
              {listing.isPublished ? 'Unpublish' : 'Publish'}
            </button>
          ) : null}
        </div>
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={dismiss} />
      {!canManage ? <p className="text-xs text-admin-muted">This account has read-only access to {divisionName}.</p> : null}
      {canManage && !listing.isPublished && (missing.length > 0 || dirty) ? (
        <p className="rounded-sm border border-amber-700/20 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          {missing.length ? `Before publishing, save a ${missing.join(', ')}.` : 'Save your changes before publishing.'}
        </p>
      ) : null}
      <p className="text-xs text-admin-muted">
        Reservation requests are {listing.reservationsOpen ? `open for published ${noun}s.` : 'closed. Guests can send an enquiry until URJ approves its reservation rules.'}
      </p>

      <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="min-w-0 space-y-6">
          <Panel kicker="Listing" title={`${label} details`}>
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
                <span className="mt-1 block font-normal text-admin-subtle">Shown on the {noun} card and in search results.</span>
              </label>
              <label className={labelClass}>
                Description
                <textarea rows={7} maxLength={5000} {...field('description')} />
              </label>
              {division === 'apartment' ? (
                <fieldset>
                  <legend className="text-xs leading-relaxed text-admin-muted">Leave a detail empty until it is verified. Empty details are not shown to visitors.</legend>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    <label className={labelClass}>
                      Apartment type
                      <input maxLength={80} {...field('apartmentType')} />
                    </label>
                    <label className={labelClass}>
                      Maximum guests
                      <input type="number" min={1} max={50} step={1} {...field('maxGuests')} />
                    </label>
                    <label className={labelClass}>
                      Bedrooms (0 for a studio)
                      <input type="number" min={0} max={50} step={1} {...field('bedrooms')} />
                    </label>
                    <label className={labelClass}>
                      Bathrooms
                      <input type="number" min={0} max={50} step={1} {...field('bathrooms')} />
                    </label>
                  </div>
                </fieldset>
              ) : null}
              <label className={labelClass}>
                Verified facilities, one per line
                <textarea rows={4} {...field('facilities')} />
              </label>
              {division === 'apartment' ? (
                <label className={labelClass}>
                  Other verified details
                  <textarea rows={4} maxLength={3000} {...field('otherDetails')} />
                </label>
              ) : null}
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
          {isHotel(listing) ? (
            <RoomTypeManager
              hotel={listing}
              canManage={canManage}
              onSaved={(next, text) => {
                setListing(next);
                setFeedback({ tone: 'positive', text });
              }}
            />
          ) : null}
        </div>
        <ProductImageManager basePath={`/api/admin${api}/${listing.id}`} images={listing.images} canManage={canManage} subject={division} onChanged={loaded.reload} onFeedback={setFeedback} />
      </div>

      <ConfirmDialog
        open={confirming}
        title={listing.isPublished ? `Unpublish this ${noun}?` : `Publish this ${noun}?`}
        description={
          listing.isPublished
            ? 'It leaves the public website and takes no new requests. Its details and existing requests are kept.'
            : `Everyone will see its details${listing.reservationsOpen ? ' and can send reservation requests' : ''}. Confirm that URJ has verified them.`
        }
        confirmLabel={listing.isPublished ? 'Unpublish' : 'Publish'}
        destructive={listing.isPublished}
        busy={saving}
        onConfirm={() => void togglePublished()}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}
