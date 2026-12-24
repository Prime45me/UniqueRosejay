'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { EmptyState, Panel, SkeletonLine, StatusPill } from '@/components/admin/AdminPrimitives';
import { useAdmin } from '@/components/admin/AdminProvider';
import { formatDateTime } from '@/lib/admin/format';
import type { AdminEnquiryDetail, EnquiryStatus } from '@/lib/admin/types';

export default function AdminEnquiryDetailPage() {
  const params = useParams<{ id: string }>();
  const id = String(params.id ?? '');
  const { hasPermission } = useAdmin();
  const canManage = hasPermission('orders:manage');
  const [enquiry, setEnquiry] = useState<AdminEnquiryDetail | null>(null);
  const [status, setStatus] = useState<EnquiryStatus>('NEW');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/enquiries/${encodeURIComponent(id)}`, { credentials: 'same-origin', cache: 'no-store' });
      const body = (await res.json().catch(() => null)) as { data?: AdminEnquiryDetail; error?: { message?: string } } | null;
      if (!res.ok || !body?.data) {
        setError(body?.error?.message ?? 'Enquiry not found.');
        return;
      }
      setEnquiry(body.data);
      setStatus(body.data.status);
      setNotes(body.data.internalNotes ?? '');
    } catch {
      setError('Could not reach the administration API.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    if (!enquiry) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/enquiries/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ status, internalNotes: notes.trim() || null })
      });
      const body = (await res.json().catch(() => null)) as { data?: { enquiry: AdminEnquiryDetail }; error?: { message?: string } } | null;
      if (!res.ok || !body?.data) {
        setFeedback(body?.error?.message ?? 'Could not save the enquiry.');
        return;
      }
      setEnquiry(body.data.enquiry);
      setFeedback('Enquiry updated.');
    } catch {
      setFeedback('Could not reach the administration API.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="space-y-4"><SkeletonLine className="h-20" /><SkeletonLine className="h-64" /></div>;
  if (error || !enquiry) return (
    <Panel><EmptyState icon="alert" title="Enquiry unavailable" description={error ?? 'Could not load this enquiry.'} /></Panel>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-admin-wine">Customer enquiry</p>
          <h2 className="mt-1 font-mono text-2xl font-semibold text-admin-obsidian">{enquiry.reference}</h2>
        </div>
        <Link href="/admin/enquiries" className="text-xs text-admin-charcoal hover:text-admin-wine">Back to enquiries</Link>
      </div>

      <div className="grid min-w-0 gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Panel kicker="Submission" title={enquiry.name}>
          <dl className="divide-y divide-admin-line text-xs">
            <div className="px-5 py-3.5"><dt className="text-admin-muted">Email</dt><dd className="mt-1 break-all text-admin-charcoal">{enquiry.email}</dd></div>
            {enquiry.phone ? <div className="px-5 py-3.5"><dt className="text-admin-muted">Phone</dt><dd className="mt-1 text-admin-charcoal">{enquiry.phone}</dd></div> : null}
            <div className="px-5 py-3.5"><dt className="text-admin-muted">Category</dt><dd className="mt-1 text-admin-charcoal">{enquiry.category}</dd></div>
            <div className="px-5 py-3.5"><dt className="text-admin-muted">Submitted</dt><dd className="mt-1 text-admin-charcoal">{formatDateTime(enquiry.createdAt)}</dd></div>
            <div className="px-5 py-4"><dt className="text-admin-muted">Message</dt><dd className="mt-2 whitespace-pre-wrap leading-relaxed text-admin-obsidian">{enquiry.message}</dd></div>
          </dl>
        </Panel>

        <div className="space-y-6">
          <Panel kicker="Workflow" title="Status and internal notes">
            {feedback ? <p role="status" className="mx-5 mt-4 text-xs text-admin-wine">{feedback}</p> : null}
            <div className="space-y-4 px-5 py-4">
              <label className="block text-xs font-medium text-admin-charcoal">
                Status
                <select
                  value={status}
                  disabled={!canManage}
                  onChange={(event) => setStatus(event.target.value as EnquiryStatus)}
                  className="mt-1 w-full rounded-sm border border-admin-line bg-white px-3 py-2"
                >
                  <option value="NEW">New</option>
                  <option value="IN_PROGRESS">In progress</option>
                  <option value="RESOLVED">Resolved</option>
                </select>
              </label>
              <label className="block text-xs font-medium text-admin-charcoal">
                Internal notes
                <textarea
                  rows={5}
                  maxLength={4000}
                  disabled={!canManage}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Internal administrative notes"
                  className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-xs text-admin-obsidian"
                />
              </label>
              {canManage ? (
                <button type="button" disabled={saving} onClick={() => void save()} className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white disabled:opacity-60">
                  {saving ? 'Saving...' : 'Save enquiry'}
                </button>
              ) : (
                <p className="text-xs text-admin-muted">This account has read-only enquiry access.</p>
              )}
            </div>
          </Panel>

          <Panel kicker="Notifications" title="Outbox">
            {enquiry.outbox.length === 0 ? (
              <p className="px-5 py-4 text-xs text-admin-muted">No notification event recorded.</p>
            ) : (
              <ul className="divide-y divide-admin-line">
                {enquiry.outbox.map((item) => (
                  <li key={item.id} className="px-5 py-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-admin-obsidian">{item.templateId}</span>
                      <StatusPill label={item.deliveryStatus} tone={item.deliveryStatus === 'SENT' ? 'positive' : 'pending'} />
                    </div>
                    <p className="mt-1 text-admin-muted">Attempt {item.attemptCount}. Delivery is disabled.</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      <Panel kicker="Workflow" title={`Status history (${enquiry.history.length})`}>
        {enquiry.history.length ? (
          <ul className="divide-y divide-admin-line">
            {enquiry.history.map((item) => (
              <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3 text-xs">
                <div><StatusPill label={item.status.replace('_', ' ')} tone="neutral" /><p className="mt-1 text-admin-muted">by {item.changedBy}</p></div>
                <time className="font-mono text-[11px] text-admin-subtle">{formatDateTime(item.createdAt)}</time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-5 py-4 text-xs text-admin-muted">No status changes recorded.</p>
        )}
      </Panel>
    </div>
  );
}
