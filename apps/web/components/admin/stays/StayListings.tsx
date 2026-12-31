'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { AdminDialog } from '@/components/admin/AdminDialog';
import { EmptyState, Panel, SkeletonLine, StatusPill } from '@/components/admin/AdminPrimitives';
import { useAdmin } from '@/components/admin/AdminProvider';
import { StaySubNav } from '@/components/admin/stays/StaySubNav';
import { Thumb } from '@/components/admin/Thumb';
import { adminSend, useAdminResource } from '@/components/admin/useAdminResource';
import { Icon } from '@/components/ui/Icon';
import { slugify } from '@/lib/admin/format';
import { ADMIN_STAYS } from '@/lib/admin/stays';
import type { AdminListing, AdminListingItem } from '@/lib/admin/types';
import { apartmentFactLine } from '@/lib/apartments/facts';
import { plural } from '@/lib/stays/format';
import type { StayDivision } from '@/lib/stays/types';

/** What the list shows beside the number of photographs. */
function summaryLine(item: AdminListingItem) {
  const { roomTypeCount: categories } = item;
  if (categories !== undefined) return `${categories} visible ${categories === 1 ? 'category' : 'categories'}`;
  return apartmentFactLine({ apartmentType: null, bedrooms: null, bathrooms: null, maxGuests: null, ...item }) || 'No property details recorded';
}

/** Every hotel or apartment, published or not, with a dialog that starts a new draft. */
export function StayListings({ division }: { division: StayDivision }) {
  const { name: divisionName, label, noun, withArticle, path, publicPath, api, manage, icon } = ADMIN_STAYS[division];
  const router = useRouter();
  const canManage = useAdmin().hasPermission(manage);
  const { data: items, error, loading } = useAdminResource<AdminListingItem[]>(api);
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
    const { data, error: failure } = await adminSend<AdminListing>('POST', api, { name: name.trim(), slug });
    if (data) {
      router.push(`${path}/${data.id}`);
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
      Add {noun}
    </button>
  ) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-admin-wine">{divisionName}</p>
          <h2 className="mt-1 font-display text-3xl font-semibold text-admin-obsidian">{label} listings</h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-admin-muted">
            Record only details URJ has verified. While no {noun} is published, the public {divisionName} page shows its
            representative showcase.
          </p>
        </div>
        {items?.length ? addButton : null}
      </div>
      <StaySubNav division={division} />

      <Panel title={`All ${noun}s`}>
        {error ? (
          <EmptyState icon="alert" title={`${divisionName} unavailable`} description={error} />
        ) : loading || !items ? (
          <div className="space-y-3 p-5">
            <SkeletonLine className="h-14" />
            <SkeletonLine className="h-14" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={icon}
            title={`No ${noun}s yet`}
            description={`Add ${withArticle} once its name and location are verified. It stays a draft until it is published.`}
            action={addButton}
          />
        ) : (
          <ul className="divide-y divide-admin-line">
            {items.map((item) => (
              <li key={item.id}>
                <Link href={`${path}/${item.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-admin-linen/35">
                  {item.image ? (
                    <Thumb src={item.image.src} alt={item.image.alt} className="h-14 w-20 shrink-0 rounded-sm border border-admin-line" />
                  ) : (
                    <span className="flex h-14 w-20 shrink-0 items-center justify-center rounded-sm border border-admin-line bg-admin-linen text-admin-muted">
                      <Icon name="image" className="h-4 w-4" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="break-words text-sm font-medium text-admin-obsidian">{item.name}</p>
                      <StatusPill label={item.isPublished ? 'Published' : 'Draft'} tone={item.isPublished ? 'positive' : 'neutral'} />
                      {item.openRequests ? <StatusPill label={`${item.openRequests} open`} tone="pending" /> : null}
                    </div>
                    <p className="mt-0.5 break-words text-xs text-admin-muted">{item.location ?? 'Location not recorded'}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-admin-subtle">
                      {summaryLine(item)} · {plural(item.imageCount, 'photograph')}
                    </p>
                  </div>
                  <Icon name="chevron-right" className="h-4 w-4 shrink-0 text-admin-muted" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <AdminDialog open={creating} onClose={() => setCreating(false)} labelledBy="new-listing-title" busy={busy}>
        <form onSubmit={create} className="space-y-4">
          <h3 id="new-listing-title" className="font-display text-2xl font-semibold text-admin-obsidian">
            Add {withArticle}
          </h3>
          <p className="text-xs leading-relaxed text-admin-muted">It starts as a draft that only administrators can see.</p>
          {formError ? (
            <p role="alert" className="rounded-sm border border-admin-wine/30 bg-admin-wine/5 px-3 py-2 text-xs text-admin-wine">
              {formError}
            </p>
          ) : null}
          <label className="block text-xs font-medium text-admin-charcoal">
            {label} name *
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
          <p className="break-all font-mono text-[10px] text-admin-subtle">Page address: {publicPath}/{slugify(name) || '…'}</p>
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
