'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { EmptyState, Panel, SkeletonLine, StatusPill } from '@/components/admin/AdminPrimitives';
import { HotelSubNav } from '@/components/admin/HotelSubNav';
import { useAdminResource } from '@/components/admin/useAdminResource';
import { formatDateTime, formatStay, RESERVATION_STATUS_OPTIONS, reservationStatusLabel, reservationStatusTone } from '@/lib/admin/format';
import type { AdminHotelListItem, AdminReservationListItem } from '@/lib/admin/types';

const EMPTY = { q: '', status: 'all', hotelId: '', from: '', to: '' };
const control = 'mt-1 w-full rounded-sm border border-admin-line bg-white px-3 py-2 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none';
const label = 'block min-w-0 text-[11px] font-medium text-admin-muted';

export default function AdminReservationsPage() {
  const [draft, setDraft] = useState(EMPTY);
  const [applied, setApplied] = useState({ ...EMPTY, page: 1 });
  const params = new URLSearchParams(Object.entries(applied).flatMap(([key, value]) => (value ? [[key, String(value)]] : [])));
  const { data, meta, error, loading } = useAdminResource<AdminReservationListItem[], { page: number; total: number; totalPages: number }>(`/hotel-reservations?${params}`);
  const hotels = useAdminResource<AdminHotelListItem[]>('/hotels').data ?? [];

  /** Selects and dates apply at once; the search box applies on Enter or Search. */
  const change = (values: Partial<typeof EMPTY>) => {
    const next = { ...draft, ...values };
    setDraft(next);
    setApplied({ ...next, page: 1 });
  };
  const search = (event: FormEvent) => {
    event.preventDefault();
    setApplied({ ...draft, page: 1 });
  };
  const filtered = JSON.stringify(draft) !== JSON.stringify(EMPTY);

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-admin-wine">Hotels</p>
        <h2 className="mt-1 font-display text-3xl font-semibold text-admin-obsidian">Reservation requests</h2>
        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-admin-muted">
          Requests from guests. None is a booking until an administrator confirms it, and the system does not know which rooms are free.
        </p>
      </div>
      <HotelSubNav />

      <Panel title={meta ? `Requests (${meta.total})` : 'Requests'}>
        <form onSubmit={search} className="grid gap-3 border-b border-admin-line p-4 sm:grid-cols-2 sm:items-end lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]">
          <label className={label}>
            Search
            <input
              value={draft.q}
              maxLength={120}
              onChange={(event) => setDraft({ ...draft, q: event.target.value })}
              placeholder="Reference, name, email or phone"
              className={control}
            />
          </label>
          <label className={label}>
            Status
            <select value={draft.status} onChange={(event) => change({ status: event.target.value })} className={control}>
              <option value="all">All statuses</option>
              <option value="open">Needs an answer</option>
              {RESERVATION_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Hotel
            <select value={draft.hotelId} onChange={(event) => change({ hotelId: event.target.value })} className={control}>
              <option value="">All hotels</option>
              {hotels.map((hotel) => (
                <option key={hotel.id} value={hotel.id}>
                  {hotel.name}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Staying from
            <input type="date" value={draft.from} max={draft.to || undefined} onChange={(event) => change({ from: event.target.value })} className={control} />
          </label>
          <label className={label}>
            Staying until
            <input type="date" value={draft.to} min={draft.from || undefined} onChange={(event) => change({ to: event.target.value })} className={control} />
          </label>
          <div className="flex gap-2">
            <button type="submit" className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white">
              Search
            </button>
            {filtered ? (
              <button type="button" onClick={() => change(EMPTY)} className="rounded-sm border border-admin-line px-3 py-2 text-xs text-admin-charcoal hover:bg-admin-linen">
                Clear
              </button>
            ) : null}
          </div>
        </form>

        {error ? (
          <EmptyState icon="alert" title="Requests unavailable" description={error} />
        ) : !data ? (
          <div className="space-y-3 p-5">
            <SkeletonLine className="h-12" />
            <SkeletonLine className="h-12" />
          </div>
        ) : data.length === 0 ? (
          <EmptyState icon="bed" title="No reservation requests" description={filtered ? 'No request matches these filters.' : 'New requests from guests will appear here.'} />
        ) : (
          <ul className={`divide-y divide-admin-line ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
            {data.map((item) => (
              <li key={item.id}>
                <Link href={`/admin/hotels/reservations/${item.id}`} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4 hover:bg-admin-linen/35">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] text-admin-obsidian">{item.reference}</span>
                      <StatusPill label={reservationStatusLabel(item.status)} tone={reservationStatusTone(item.status)} />
                    </div>
                    <p className="mt-1 break-words text-sm font-medium text-admin-obsidian">{item.guestName}</p>
                    <p className="mt-0.5 break-words text-xs text-admin-muted">
                      {item.hotelName} · {item.roomTypeName ?? 'No preference'} · {item.guests} guest{item.guests === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="text-xs sm:text-right">
                    <p className="text-admin-charcoal">{formatStay(item.checkIn, item.checkOut)}</p>
                    <time className="mt-1 block font-mono text-[11px] text-admin-subtle">Sent {formatDateTime(item.createdAt)}</time>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}

        {meta && meta.totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-admin-line px-5 py-3 text-xs text-admin-muted">
            <span>
              Page {meta.page} of {meta.totalPages}
            </span>
            <div className="flex gap-2">
              {[
                { text: 'Previous', page: meta.page - 1, disabled: meta.page <= 1 },
                { text: 'Next', page: meta.page + 1, disabled: meta.page >= meta.totalPages }
              ].map((button) => (
                <button
                  key={button.text}
                  type="button"
                  disabled={button.disabled || loading}
                  onClick={() => setApplied({ ...applied, page: button.page })}
                  className="rounded-sm border border-admin-line px-3 py-1.5 text-admin-charcoal hover:bg-admin-linen disabled:opacity-40"
                >
                  {button.text}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
