'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { AdminDialog } from '@/components/admin/AdminDialog';
import { EmptyState, Panel, SkeletonLine, StatusPill } from '@/components/admin/AdminPrimitives';
import { useAdmin } from '@/components/admin/AdminProvider';
import { HotelSubNav } from '@/components/admin/HotelSubNav';
import { Thumb } from '@/components/admin/Thumb';
import { adminSend, useAdminResource } from '@/components/admin/useAdminResource';
import { Icon } from '@/components/ui/Icon';
import { slugify } from '@/lib/admin/format';
import type { AdminHotelDetail, AdminHotelListItem } from '@/lib/admin/types';

export default function AdminHotelsPage() {
  const router = useRouter();
  const canManage = useAdmin().hasPermission('hotels:manage');
  const { data: hotels, error, loading } = useAdminResource<AdminHotelListItem[]>('/hotels');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const create = async (event: FormEvent) => {
    event.preventDefault();
    const slug = slugify(name);
    if (!slug) {
      setFormError('Enter a name that contains letters or numbers.');
      return;
    }
    setBusy(true);
    setFormError(null);
    const { data, error: failure } = await adminSend<AdminHotelDetail>('POST', '/hotels', { name: name.trim(), slug });
    if (data) {
      router.push(`/admin/hotels/${data.id}`);
      return;
    }
    setFormError(failure);
    setBusy(false);
  };

  const addButton = canManage ? (
    <button
      type="button"
      onClick={() => {
        setName('');
        setFormError(null);
        setCreating(true);
      }}
      className="inline-flex items-center gap-2 rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white hover:bg-admin-charcoal"
    >
      <Icon name="plus" className="h-3.5 w-3.5" />
      Add hotel
    </button>
  ) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-admin-wine">Hotels</p>
          <h2 className="mt-1 font-display text-3xl font-semibold text-admin-obsidian">Hotel listings</h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-admin-muted">
            Record only details URJ has verified. While no hotel is published, the public Hotels page shows its representative showcase.
          </p>
        </div>
        {hotels?.length ? addButton : null}
      </div>
      <HotelSubNav />

      <Panel title="All hotels">
        {error ? (
          <EmptyState icon="alert" title="Hotels unavailable" description={error} />
        ) : loading || !hotels ? (
          <div className="space-y-3 p-5">
            <SkeletonLine className="h-14" />
            <SkeletonLine className="h-14" />
          </div>
        ) : hotels.length === 0 ? (
          <EmptyState
            icon="bed"
            title="No hotels yet"
            description="Add a hotel once its name and location are verified. It stays a draft until it is published."
            action={addButton}
          />
        ) : (
          <ul className="divide-y divide-admin-line">
            {hotels.map((hotel) => (
              <li key={hotel.id}>
                <Link href={`/admin/hotels/${hotel.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-admin-linen/35">
                  {hotel.image ? (
                    <Thumb src={hotel.image.src} alt={hotel.image.alt} className="h-14 w-20 shrink-0 rounded-sm border border-admin-line" />
                  ) : (
                    <span className="flex h-14 w-20 shrink-0 items-center justify-center rounded-sm border border-admin-line bg-admin-linen text-admin-muted">
                      <Icon name="image" className="h-4 w-4" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="break-words text-sm font-medium text-admin-obsidian">{hotel.name}</p>
                      <StatusPill label={hotel.isPublished ? 'Published' : 'Draft'} tone={hotel.isPublished ? 'positive' : 'neutral'} />
                      {hotel.openRequests ? <StatusPill label={`${hotel.openRequests} open`} tone="pending" /> : null}
                    </div>
                    <p className="mt-0.5 break-words text-xs text-admin-muted">{hotel.location ?? 'Location not recorded'}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-admin-subtle">
                      {hotel.roomTypeCount} visible {hotel.roomTypeCount === 1 ? 'category' : 'categories'} · {hotel.imageCount} {hotel.imageCount === 1 ? 'photograph' : 'photographs'}
                    </p>
                  </div>
                  <Icon name="chevron-right" className="h-4 w-4 shrink-0 text-admin-muted" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <AdminDialog open={creating} onClose={() => setCreating(false)} labelledBy="new-hotel-title" busy={busy}>
        <form onSubmit={create} className="space-y-4">
          <h3 id="new-hotel-title" className="font-display text-2xl font-semibold text-admin-obsidian">
            Add a hotel
          </h3>
          <p className="text-xs leading-relaxed text-admin-muted">It starts as a draft that only administrators can see.</p>
          {formError ? (
            <p role="alert" className="rounded-sm border border-admin-wine/30 bg-admin-wine/5 px-3 py-2 text-xs text-admin-wine">
              {formError}
            </p>
          ) : null}
          <label className="block text-xs font-medium text-admin-charcoal">
            Hotel name *
            <input
              data-autofocus
              required
              minLength={2}
              maxLength={160}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
            />
          </label>
          <p className="break-all font-mono text-[10px] text-admin-subtle">Page address: /hotels/{slugify(name) || '…'}</p>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => setCreating(false)}
              className="rounded-sm border border-admin-line px-4 py-2 text-xs font-medium text-admin-charcoal hover:bg-admin-linen"
            >
              Cancel
            </button>
            <button type="submit" disabled={busy} className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white hover:bg-admin-charcoal disabled:opacity-50">
              {busy ? 'Creating…' : 'Create draft'}
            </button>
          </div>
        </form>
      </AdminDialog>
    </div>
  );
}
