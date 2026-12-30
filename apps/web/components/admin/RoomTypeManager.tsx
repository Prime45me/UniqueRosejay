'use client';

import { useState, type FormEvent } from 'react';
import { AdminDialog } from '@/components/admin/AdminDialog';
import { ConfirmDialog, Panel, StatusPill } from '@/components/admin/AdminPrimitives';
import { adminSend } from '@/components/admin/useAdminResource';
import { linesToList } from '@/lib/admin/format';
import type { AdminHotelDetail, AdminRoomType } from '@/lib/admin/types';

const inputClass = 'mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none';
const labelClass = 'block text-xs font-medium text-admin-charcoal';
const EMPTY = { name: '', description: '', maxGuests: '', features: '', isActive: true };

/** Accommodation categories of one hotel. */
export function RoomTypeManager({ hotel, canManage, onSaved }: { hotel: AdminHotelDetail; canManage: boolean; onSaved: (hotel: AdminHotelDetail, message: string) => void }) {
  /** The category being edited, or 'new'. */
  const [editing, setEditing] = useState<AdminRoomType | 'new' | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [removing, setRemoving] = useState<AdminRoomType | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const base = `/hotels/${hotel.id}/room-types`;

  const open = (room: AdminRoomType | 'new') => {
    setForm(
      room === 'new'
        ? EMPTY
        : {
            name: room.name,
            description: room.description ?? '',
            maxGuests: room.maxGuests ? String(room.maxGuests) : '',
            features: room.features.join('\n'),
            isActive: room.isActive
          }
    );
    setError(null);
    setEditing(room);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    setBusy(true);
    const body = {
      name: form.name,
      description: form.description,
      maxGuests: form.maxGuests ? Number(form.maxGuests) : null,
      features: linesToList(form.features),
      isActive: form.isActive
    };
    const result = await adminSend<AdminHotelDetail>(editing === 'new' ? 'POST' : 'PATCH', editing === 'new' ? base : `${base}/${editing.id}`, body);
    setBusy(false);
    if (!result.data) {
      setError(result.error);
      return;
    }
    setEditing(null);
    onSaved(result.data, editing === 'new' ? 'Category added.' : 'Category saved.');
  };

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    const result = await adminSend<AdminHotelDetail>('DELETE', `${base}/${removing.id}`);
    setBusy(false);
    if (!result.data) {
      setError(result.error);
      return;
    }
    setRemoving(null);
    onSaved(result.data, 'Category deleted.');
  };

  const linkButton = 'rounded-sm px-2 py-1.5 text-[11px] font-medium text-admin-charcoal hover:bg-admin-linen';

  return (
    <Panel
      kicker="Accommodation"
      title={`Categories (${hotel.roomTypes.length})`}
      action={
        canManage ? (
          <button type="button" onClick={() => open('new')} className="rounded-sm border border-admin-line px-3 py-1.5 text-xs font-medium text-admin-obsidian hover:bg-admin-linen">
            Add category
          </button>
        ) : null
      }
    >
      {hotel.roomTypes.length === 0 ? (
        <p className="px-5 py-6 text-xs leading-relaxed text-admin-muted">
          No categories recorded. The hotel page leaves this section out, and guests can only ask for a stay without a preference.
        </p>
      ) : (
        <ul className="divide-y divide-admin-line">
          {hotel.roomTypes.map((room) => (
            <li key={room.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="break-words text-sm font-medium text-admin-obsidian">{room.name}</p>
                  {room.isActive ? null : <StatusPill label="Hidden" />}
                </div>
                <p className="mt-0.5 text-xs text-admin-muted">
                  {room.maxGuests ? `Up to ${room.maxGuests} guest${room.maxGuests === 1 ? '' : 's'}` : 'Capacity not recorded'}
                  {room.features.length ? ` · ${room.features.join(', ')}` : ''}
                </p>
                {room.description ? <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-admin-charcoal">{room.description}</p> : null}
              </div>
              {canManage ? (
                <div className="flex shrink-0 gap-1">
                  <button type="button" onClick={() => open(room)} aria-label={`Edit ${room.name}`} className={linkButton}>
                    Edit
                  </button>
                  {room.requestCount === 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setRemoving(room);
                      }}
                      aria-label={`Delete ${room.name}`}
                      className={`${linkButton} text-admin-wine`}
                    >
                      Delete
                    </button>
                  ) : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <AdminDialog open={editing !== null} onClose={() => setEditing(null)} labelledBy="room-type-title" busy={busy}>
        <form onSubmit={save} className="space-y-4">
          <h3 id="room-type-title" className="font-display text-2xl font-semibold text-admin-obsidian">
            {editing === 'new' ? 'Add a category' : 'Edit category'}
          </h3>
          {error ? (
            <p role="alert" className="rounded-sm border border-admin-wine/30 bg-admin-wine/5 px-3 py-2 text-xs text-admin-wine">
              {error}
            </p>
          ) : null}
          <label className={labelClass}>
            Name *
            <input data-autofocus required minLength={2} maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputClass} />
          </label>
          <label className={labelClass}>
            Most guests per room
            <input type="number" min={1} max={50} step={1} value={form.maxGuests} onChange={(e) => setForm({ ...form, maxGuests: e.target.value })} className={inputClass} />
            <span className="mt-1 block font-normal text-admin-subtle">Leave empty until it is confirmed. When set, larger parties cannot request this category.</span>
          </label>
          <label className={labelClass}>
            Description
            <textarea rows={3} maxLength={1000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputClass} />
          </label>
          <label className={labelClass}>
            Verified features, one per line
            <textarea rows={3} value={form.features} onChange={(e) => setForm({ ...form, features: e.target.value })} className={inputClass} />
          </label>
          <label className="flex items-center gap-2 text-xs text-admin-charcoal">
            <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
            Show this category to guests
          </label>
          <div className="flex justify-end gap-3">
            <button type="button" disabled={busy} onClick={() => setEditing(null)} className="rounded-sm border border-admin-line px-4 py-2 text-xs font-medium text-admin-charcoal hover:bg-admin-linen">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white hover:bg-admin-charcoal disabled:opacity-50">
              {busy ? 'Saving…' : 'Save category'}
            </button>
          </div>
        </form>
      </AdminDialog>

      <ConfirmDialog
        open={removing !== null}
        title={`Delete ${removing?.name ?? 'category'}?`}
        description="It has no reservation requests. This cannot be undone."
        confirmLabel="Delete category"
        destructive
        busy={busy}
        onConfirm={() => void remove()}
        onCancel={() => setRemoving(null)}
      >
        {error ? (
          <p role="alert" className="text-xs text-admin-wine">
            {error}
          </p>
        ) : null}
      </ConfirmDialog>
    </Panel>
  );
}
