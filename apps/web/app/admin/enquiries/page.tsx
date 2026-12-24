'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { EmptyState, Panel, SkeletonLine, StatusPill } from '@/components/admin/AdminPrimitives';
import type { AdminEnquiryListItem, EnquiryStatus } from '@/lib/admin/types';
import { formatDateTime } from '@/lib/admin/format';

export default function AdminEnquiriesPage() {
  const [items, setItems] = useState<AdminEnquiryListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'all' | EnquiryStatus>('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    params.set('status', status);
    try {
      const res = await fetch(`/api/admin/enquiries?${params.toString()}`, { credentials: 'same-origin', cache: 'no-store' });
      const body = (await res.json().catch(() => null)) as { data?: AdminEnquiryListItem[]; error?: { message?: string } } | null;
      if (!res.ok || !body?.data) {
        setError(body?.error?.message ?? 'Could not load enquiries.');
        return;
      }
      setItems(body.data);
    } catch {
      setError('Could not reach the administration API.');
    } finally {
      setLoading(false);
    }
  }, [query, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const tone = (value: EnquiryStatus) => value === 'RESOLVED' ? 'positive' : value === 'IN_PROGRESS' ? 'pending' : 'neutral';

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-admin-wine">Workspace</p>
        <h2 className="mt-1 font-display text-3xl font-semibold text-admin-obsidian">Customer enquiries</h2>
        <p className="mt-1 text-xs text-admin-muted">Review submissions and manage the internal enquiry workflow.</p>
      </div>

      <Panel title="Inbox">
        <div className="flex flex-col gap-3 border-b border-admin-line p-4 sm:flex-row">
          <label className="flex-1">
            <span className="sr-only">Search enquiries</span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search reference, name, email or message"
              className="w-full rounded-sm border border-admin-line px-3 py-2 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
            />
          </label>
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value as 'all' | EnquiryStatus)}
            className="rounded-sm border border-admin-line bg-white px-3 py-2 text-xs text-admin-obsidian"
          >
            <option value="all">All statuses</option>
            <option value="NEW">New</option>
            <option value="IN_PROGRESS">In progress</option>
            <option value="RESOLVED">Resolved</option>
          </select>
          <button type="button" onClick={() => void load()} className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white">
            Apply
          </button>
        </div>

        {loading ? (
          <div className="space-y-2 p-5"><SkeletonLine /><SkeletonLine /><SkeletonLine /></div>
        ) : error ? (
          <EmptyState icon="alert" title="Inbox unavailable" description={error} />
        ) : items.length === 0 ? (
          <EmptyState icon="mail" title="No enquiries" description="No submissions match the selected filters." />
        ) : (
          <div className="divide-y divide-admin-line">
            {items.map((item) => (
              <Link key={item.id} href={`/admin/enquiries/${item.id}`} className="block px-5 py-4 hover:bg-admin-linen/35">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] text-admin-obsidian">{item.reference}</span>
                      <StatusPill label={item.status.replace('_', ' ')} tone={tone(item.status)} />
                    </div>
                    <p className="mt-1 text-sm font-medium text-admin-obsidian">{item.name}</p>
                    <p className="mt-0.5 break-all text-xs text-admin-muted">{item.email}</p>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-admin-charcoal">{item.messagePreview}</p>
                  </div>
                  <time className="font-mono text-[11px] text-admin-subtle">{formatDateTime(item.createdAt)}</time>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
