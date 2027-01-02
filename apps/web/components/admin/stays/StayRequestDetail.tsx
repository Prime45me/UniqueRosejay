'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { FeedbackBanner } from '@/components/admin/AdminDialog';
import { ConfirmDialog, EmptyState, Panel, SkeletonLine, StatusPill } from '@/components/admin/AdminPrimitives';
import { useAdmin } from '@/components/admin/AdminProvider';
import { adminSend, useAdminResource } from '@/components/admin/useAdminResource';
import { formatDateTime, formatStay, reservationStatusLabel, reservationStatusTone } from '@/lib/admin/format';
import { ADMIN_STAYS } from '@/lib/admin/stays';
import type { AdminReservationDetail, ReservationStatus } from '@/lib/admin/types';
import type { StayDivision } from '@/lib/stays/types';

const actionsFor = (held: string): Record<ReservationStatus, { button: string; title: string; description: string }> => ({
  REQUESTED: { button: '', title: '', description: '' },
  IN_REVIEW: { button: 'Start review', title: 'Start reviewing this request?', description: 'The guest will see that URJ is looking at it.' },
  CONFIRMED: {
    button: 'Confirm stay',
    title: 'Confirm this stay?',
    description: `The system does not check that ${held === 'apartment' ? 'an apartment' : 'a room'} is free. Confirm only when URJ has checked the ${held}, and agreed the rate and terms with the guest.`
  },
  DECLINED: { button: 'Decline', title: 'Decline this request?', description: 'This is final. The guest would have to send a new request.' },
  CANCELLED: { button: 'Cancel request', title: 'Cancel this request?', description: 'This is final. The guest would have to send a new request.' }
});

const EMAIL_RESULT = { PENDING: 'Waiting to send', NOT_CONFIGURED: 'Not sent', SENT: 'Sent', FAILED: 'Failed' };
const emailName = (type: string) =>
  ({
    RECEIVED: type.startsWith('STAFF_') ? 'Staff: new request' : 'Guest: request received',
    CONFIRMED: 'Guest: stay confirmed',
    DECLINED: 'Guest: request declined',
    CANCELLED: 'Guest: request cancelled'
  })[type.split('_').pop()!] ?? type;

/** One reservation request: what the guest asked, its history, the decision and staff notes. */
export function StayRequestDetail({ division }: { division: StayDivision }) {
  const { label: listingLabel, held, path, requestsApi, manage } = ADMIN_STAYS[division];
  const actions = actionsFor(held);
  const id = String(useParams<{ id: string }>().id ?? '');
  const url = `${requestsApi}/${encodeURIComponent(id)}`;
  const canManage = useAdmin().hasPermission(manage);
  const loaded = useAdminResource<AdminReservationDetail>(url);
  const [request, setRequest] = useState<AdminReservationDetail | null>(null);
  const [notes, setNotes] = useState('');
  const [target, setTarget] = useState<ReservationStatus | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'positive' | 'negative'; text: string } | null>(null);
  const dismiss = useCallback(() => setFeedback(null), []);

  useEffect(() => {
    if (!loaded.data) return;
    setRequest(loaded.data);
    setNotes(loaded.data.internalNotes ?? '');
  }, [loaded.data]);

  if (loaded.error && !request) {
    return (
      <Panel>
        <EmptyState icon="alert" title="Request unavailable" description={loaded.error} />
      </Panel>
    );
  }
  if (!request) {
    return (
      <div className="space-y-4">
        <SkeletonLine className="h-20" />
        <SkeletonLine className="h-64" />
      </div>
    );
  }

  const send = async (body: object, success: string) => {
    setBusy(true);
    const { data, error } = await adminSend<AdminReservationDetail>('PATCH', url, body);
    setBusy(false);
    setTarget(null);
    if (data) setRequest(data);
    setFeedback(data ? { tone: 'positive', text: success } : { tone: 'negative', text: error! });
  };

  const rows: [string, string][] = [
    ...(division === 'hotel'
      ? ([
          [listingLabel, request.hotelName ?? ''],
          ['Accommodation', request.roomTypeName ?? 'No preference']
        ] as [string, string][])
      : ([[listingLabel, request.apartmentName ?? '']] as [string, string][])),
    ['Stay', formatStay(request.checkIn, request.checkOut)],
    ['Guests', String(request.guests)],
    ['Email', request.guestEmail],
    ['Phone', request.guestPhone],
    ['Sent', formatDateTime(request.createdAt)]
  ];

  return (
    <div className="space-y-6">
      <div>
        <Link href={`${path}/reservations`} className="text-xs text-admin-muted hover:text-admin-obsidian">
          ← All reservation requests
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h2 className="font-mono text-2xl font-semibold text-admin-obsidian">{request.reference}</h2>
          <StatusPill label={reservationStatusLabel(request.status)} tone={reservationStatusTone(request.status)} />
        </div>
      </div>
      <FeedbackBanner feedback={feedback} onDismiss={dismiss} />

      <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="min-w-0 space-y-6">
          <Panel kicker="Request" title={request.guestName}>
            <dl className="divide-y divide-admin-line text-xs">
              {rows.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 px-5 py-3">
                  <dt className="shrink-0 text-admin-muted">{label}</dt>
                  <dd className="min-w-0 break-words text-right text-admin-obsidian">{value}</dd>
                </div>
              ))}
              {request.specialRequests ? (
                <div className="px-5 py-4">
                  <dt className="text-admin-muted">Additional requests</dt>
                  <dd className="mt-2 whitespace-pre-wrap break-words leading-relaxed text-admin-obsidian">{request.specialRequests}</dd>
                </div>
              ) : null}
            </dl>
          </Panel>

          <Panel kicker="Workflow" title={`History (${request.history.length})`}>
            <ul className="divide-y divide-admin-line">
              {request.history.map((item) => (
                <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3 text-xs">
                  <div className="min-w-0">
                    <StatusPill label={reservationStatusLabel(item.status)} tone={reservationStatusTone(item.status)} />
                    {item.note ? <p className="mt-1.5 whitespace-pre-wrap break-words text-admin-charcoal">{item.note}</p> : null}
                    <p className="mt-1 break-all text-admin-muted">by {item.changedBy}</p>
                  </div>
                  <time className="font-mono text-[11px] text-admin-subtle">{formatDateTime(item.createdAt)}</time>
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <div className="min-w-0 space-y-6">
          <Panel kicker="Decision" title="Status">
            <div className="space-y-3 px-5 py-4 text-xs leading-relaxed text-admin-muted">
              {request.status === 'CONFIRMED' ? (
                <p className="rounded-sm border border-amber-700/20 bg-amber-50 px-3 py-2 text-amber-900">
                  Confirmed records a decision made by staff. The system did not check that the {held} is free on these dates.
                </p>
              ) : null}
              {!canManage ? (
                <p>This account has read-only access to reservation requests.</p>
              ) : request.allowedStatuses.length ? (
                <>
                  <p>
                    {request.emailReady
                      ? 'Confirming, declining or cancelling emails the guest. Starting a review does not.'
                      : 'Contact the guest yourself: email is not connected, so changing the status sends nothing.'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {request.allowedStatuses.map((status) => (
                      <button
                        key={status}
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setNote('');
                          setTarget(status);
                        }}
                        className={`rounded-sm border px-3 py-2 text-xs font-medium disabled:opacity-50 ${
                          status === 'CONFIRMED'
                            ? 'border-admin-obsidian bg-admin-obsidian text-white hover:bg-admin-charcoal'
                            : status === 'IN_REVIEW'
                              ? 'border-admin-line text-admin-obsidian hover:bg-admin-linen'
                              : 'border-admin-wine/30 text-admin-wine hover:bg-admin-wine/5'
                        }`}
                      >
                        {actions[status].button}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <p>This request is closed. Its status cannot change.</p>
              )}
            </div>
          </Panel>

          <Panel kicker="Staff only" title="Internal notes">
            <div className="space-y-3 px-5 py-4">
              <textarea
                aria-label="Internal notes"
                rows={5}
                maxLength={4000}
                disabled={!canManage || busy}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                className="w-full rounded-sm border border-admin-line px-3 py-2 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none disabled:bg-admin-linen/50"
              />
              {canManage ? (
                <button
                  type="button"
                  disabled={busy || notes.trim() === (request.internalNotes ?? '')}
                  onClick={() => void send({ internalNotes: notes }, 'Internal notes saved.')}
                  className="rounded-sm border border-admin-line px-4 py-2 text-xs font-medium text-admin-obsidian hover:bg-admin-linen disabled:opacity-50"
                >
                  Save notes
                </button>
              ) : null}
            </div>
          </Panel>

          <Panel kicker="Notifications" title="Emails">
            {request.emailReady ? null : (
              <p className="px-5 pt-4 text-xs leading-relaxed text-admin-muted">Email is not connected, so new events are only recorded.</p>
            )}
            <ul className="divide-y divide-admin-line pb-2">
              {request.outbox.map((event) => (
                <li key={event.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs">
                  <span className="min-w-0">
                    <span className="block text-admin-obsidian">{emailName(event.notificationType)}</span>
                    <span className="break-words text-admin-muted">
                      {formatDateTime(event.createdAt)}
                      {event.failure ? ` · ${event.failure}` : ''}
                    </span>
                  </span>
                  <StatusPill label={EMAIL_RESULT[event.deliveryStatus]} tone={event.deliveryStatus === 'SENT' ? 'positive' : event.deliveryStatus === 'FAILED' ? 'negative' : 'pending'} />
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>

      <ConfirmDialog
        open={target !== null}
        title={target ? actions[target].title : ''}
        description={target ? `${actions[target].description}${request.emailReady && target !== 'IN_REVIEW' ? ' The guest is emailed at once.' : ''}` : ''}
        confirmLabel={target ? actions[target].button : ''}
        destructive={target === 'DECLINED' || target === 'CANCELLED'}
        busy={busy}
        onConfirm={() => target && void send({ status: target, note: note.trim() || undefined }, `Status changed to ${reservationStatusLabel(target).toLowerCase()}.`)}
        onCancel={() => setTarget(null)}
      >
        <label className="block text-xs font-medium text-admin-charcoal">
          Note for the history (staff only, optional)
          <textarea
            rows={2}
            maxLength={2000}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-xs text-admin-obsidian"
          />
        </label>
      </ConfirmDialog>
    </div>
  );
}
