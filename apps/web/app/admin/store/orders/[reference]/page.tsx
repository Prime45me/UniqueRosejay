'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { AdminDialog, FeedbackBanner, apiErrorMessage } from '@/components/admin/AdminDialog';
import { EmptyState, Panel, SkeletonLine, StatusPill } from '@/components/admin/AdminPrimitives';
import { useAdmin } from '@/components/admin/AdminProvider';
import { StoreSubNav } from '@/components/admin/StoreSubNav';
import { Icon } from '@/components/ui/Icon';
import {
  formatDateTime,
  formatMoney,
  formatOptionValues,
  formatOrderStatus,
  formatPaymentStatus
} from '@/lib/admin/format';
import type { AdminOrderDetail, OrderStatus } from '@/lib/admin/types';

function orderTone(status: OrderStatus): 'pending' | 'positive' | 'negative' {
  if (status === 'PENDING_REVIEW') return 'pending';
  if (status === 'CANCELLED') return 'negative';
  return 'positive';
}

const EMAIL_NAME: Record<string, string> = {
  ORDER_RECEIVED: 'Customer: order request received',
  ORDER_PAID: 'Customer: payment received',
  ORDER_CANCELLED: 'Customer: order cancelled',
  ORDER_NOT_PAID: 'Customer: not paid, order cancelled',
  STAFF_ORDER_RECEIVED: 'Staff: new order request',
  STAFF_ORDER_PAID: 'Staff: new paid order',
  STAFF_PAYMENT_CHECK: 'Staff: payment needs checking'
};
const EMAIL_RESULT = { PENDING: 'Waiting to send', NOT_CONFIGURED: 'Not sent', SENT: 'Sent', FAILED: 'Failed' };

const PAYMENT_RESULT = {
  PENDING: 'Started, not paid yet',
  SUCCESS: 'Paid',
  FAILED: 'Failed',
  ABANDONED: 'Not completed',
  REVIEW: 'Amount does not match',
  REFUNDED: 'Refunded'
};

export default function AdminOrderDetailPage() {
  const params = useParams<{ reference: string }>();
  const reference = String(params.reference ?? '');
  const router = useRouter();
  const { hasPermission } = useAdmin();
  const canManage = hasPermission('orders:manage');
  const canAudit = hasPermission('audit:read');

  const [order, setOrder] = useState<AdminOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'positive' | 'negative'; text: string } | null>(null);

  const [targetStatus, setTargetStatus] = useState<OrderStatus | null>(null);
  const [transitionNote, setTransitionNote] = useState('');
  const [restockItems, setRestockItems] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [fulfilmentNote, setFulfilmentNote] = useState('');
  const [handoverNote, setHandoverNote] = useState('');
  const [fulfilmentSaving, setFulfilmentSaving] = useState(false);
  const [handoverSaving, setHandoverSaving] = useState(false);

  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const cancelling = targetStatus === 'CANCELLED';
  const noteRequired = cancelling && !restockItems;
  const closeDialog = () => {
    setTargetStatus(null);
    setTransitionNote('');
    setDialogError(null);
  };

  const load = useCallback(async () => {
    if (!reference) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/store/orders/${encodeURIComponent(reference)}`, {
        credentials: 'same-origin',
        cache: 'no-store'
      });
      const body = (await res.json().catch(() => null)) as {
        data?: AdminOrderDetail;
        error?: { message?: string };
      } | null;
      if (!res.ok || !body?.data) {
        setError(body?.error?.message ?? 'Order not found.');
        return;
      }
      setOrder(body.data);
      setFulfilmentNote(body.data.internalFulfilment.note ?? '');
    } catch {
      setError('Could not reach the administration API.');
    } finally {
      setLoading(false);
    }
  }, [reference]);

  useEffect(() => {
    void load();
  }, [load]);

  const executeTransition = async () => {
    if (!order || !targetStatus) return;
    if (noteRequired && !transitionNote.trim()) {
      setDialogError('Add a note explaining why reserved stock is not being restored.');
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    setDialogError(null);
    try {
      const res = await fetch(`/api/admin/store/orders/${encodeURIComponent(order.reference)}/status`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          status: targetStatus,
          note: transitionNote.trim() || undefined,
          // Only meaningful for cancellations; omitted otherwise (the API rejects it on other transitions).
          ...(targetStatus === 'CANCELLED' ? { restockItems } : {})
        })
      });
      const body = (await res.json().catch(() => null)) as {
        data?: { order: AdminOrderDetail; restocked: { sku: string; delta: number }[] };
        error?: { message?: string };
      } | null;
      if (!res.ok || !body?.data) {
        // Keep the dialog open so the note is not lost; refresh in case another admin changed the order.
        setDialogError(apiErrorMessage(body, 'Status update failed.'));
        if (res.status === 409 || res.status === 400) void load();
        return;
      }
      setOrder(body.data.order);
      const units = body.data.restocked.reduce((sum, r) => sum + r.delta, 0);
      const restockMsg =
        targetStatus === 'CANCELLED'
          ? units > 0
            ? ` ${units} reserved unit${units === 1 ? '' : 's'} returned to stock across ${body.data.restocked.length} variant${body.data.restocked.length === 1 ? '' : 's'}.`
            : ' Reserved stock was not restored.'
          : '';
      setFeedback({
        tone: 'positive',
        text: `Order ${order.reference} updated to ${formatOrderStatus(targetStatus)}.${restockMsg}`
      });
      closeDialog();
    } catch {
      setDialogError('Could not reach the administration API. Check the order history before retrying.');
    } finally {
      setSubmitting(false);
    }
  };

  const deleteTestOrder = async () => {
    if (!order) return;
    setDeleting(true);
    setDialogError(null);
    try {
      const res = await fetch(`/api/admin/store/orders/${encodeURIComponent(order.reference)}`, { method: 'DELETE', credentials: 'same-origin' });
      if (!res.ok) {
        setDialogError(apiErrorMessage(await res.json().catch(() => null), 'The test order could not be deleted.'));
        return;
      }
      router.push('/admin/store/orders');
    } catch {
      setDialogError('Could not reach the administration API. Check the order list before retrying.');
    } finally {
      setDeleting(false);
    }
  };

  const saveFulfilmentNote = async () => {
    if (!order) return;
    setFulfilmentSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/store/orders/${encodeURIComponent(order.reference)}/fulfilment`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ note: fulfilmentNote.trim() || null })
      });
      const body = (await res.json().catch(() => null)) as {
        data?: { order: AdminOrderDetail };
        error?: { message?: string };
      } | null;
      if (!res.ok || !body?.data) {
        setFeedback({ tone: 'negative', text: apiErrorMessage(body, 'Fulfilment note update failed.') });
        return;
      }
      setOrder(body.data.order);
      setFulfilmentNote(body.data.order.internalFulfilment.note ?? '');
      setFeedback({ tone: 'positive', text: 'Internal fulfilment note saved.' });
    } catch {
      setFeedback({ tone: 'negative', text: 'Could not reach the administration API.' });
    } finally {
      setFulfilmentSaving(false);
    }
  };

  const recordHandover = async () => {
    if (!order) return;
    setHandoverSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/store/orders/${encodeURIComponent(order.reference)}/handover`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ note: handoverNote.trim() || undefined })
      });
      const body = (await res.json().catch(() => null)) as {
        data?: { order: AdminOrderDetail };
        error?: { message?: string };
      } | null;
      if (!res.ok || !body?.data) {
        setFeedback({ tone: 'negative', text: apiErrorMessage(body, 'Handover could not be recorded.') });
        if (res.status === 409) await load();
        return;
      }
      setOrder(body.data.order);
      setHandoverNote('');
      setFeedback({ tone: 'positive', text: 'Handover recorded. The order lifecycle status was not changed.' });
    } catch {
      setFeedback({ tone: 'negative', text: 'Could not reach the administration API.' });
    } finally {
      setHandoverSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <StoreSubNav />
        <SkeletonLine className="h-24" />
        <SkeletonLine className="h-72" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="space-y-6">
        <StoreSubNav />
        <Panel>
          <EmptyState
            icon="alert"
            title="Order unavailable"
            description={error ?? 'Could not load this order.'}
            action={
              <Link href="/admin/store/orders" className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white">
                Back to orders
              </Link>
            }
          />
        </Panel>
      </div>
    );
  }

  const addr = order.fulfilment.address;
  const isTestOrder = order.payments.length > 0 && order.payments.every((payment) => payment.isTest);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <StoreSubNav />
        <Link
          href="/admin/store/orders"
          className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-admin-charcoal hover:text-admin-wine"
        >
          <Icon name="chevron-left" className="h-3.5 w-3.5" />
          Back to orders
        </Link>
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {isTestOrder && canManage ? (
        <section className="flex flex-col gap-3 rounded-sm border border-admin-line bg-white px-5 py-4 text-xs text-admin-charcoal sm:flex-row sm:items-center sm:justify-between">
          <p>
            <strong className="text-admin-obsidian">Test order.</strong> No real money was taken.{' '}
            {order.status === 'CANCELLED' ? 'You can delete it when you no longer need it.' : 'To delete it, cancel it first.'}
          </p>
          {order.status === 'CANCELLED' ? (
            <button
              type="button"
              onClick={() => {
                setDialogError(null);
                setConfirmingDelete(true);
              }}
              className="shrink-0 rounded-sm border border-admin-wine/40 px-4 py-2 text-xs font-medium text-admin-wine hover:bg-admin-wine/5"
            >
              Delete test order
            </button>
          ) : null}
        </section>
      ) : null}

      {order.paymentStatus === 'PAID' && order.status === 'CANCELLED' && !isTestOrder ? (
        <p role="alert" className="rounded-sm border border-admin-wine/30 bg-admin-wine/5 px-5 py-4 text-xs text-admin-wine">
          This order is cancelled, but it was paid. Refund the payment in your Paystack dashboard.
        </p>
      ) : order.payments.some((payment) => payment.status === 'REVIEW') || order.payments.filter((payment) => payment.status === 'SUCCESS').length > 1 ? (
        <p role="alert" className="rounded-sm border border-admin-wine/30 bg-admin-wine/5 px-5 py-4 text-xs text-admin-wine">
          A payment for this order needs checking in your Paystack dashboard. See the status history below.
        </p>
      ) : order.paymentStatus === 'AWAITING_PAYMENT' && order.status !== 'CANCELLED' ? (
        <p className="rounded-sm border border-amber-700/20 bg-amber-50 px-5 py-4 text-xs text-amber-900">
          This order is not paid yet. Do not prepare or hand it over until the payment shows as Paid.
        </p>
      ) : null}

      {/* Header */}
      <section className="flex flex-col justify-between gap-4 rounded-sm border border-admin-line bg-white px-6 py-5 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill label={formatOrderStatus(order.status)} tone={orderTone(order.status)} />
            <StatusPill label={formatPaymentStatus(order.paymentStatus)} tone="neutral" />
            {order.internalFulfilment.handoverStatus === 'RECORDED' ? <StatusPill label="Handover recorded" tone="neutral" /> : null}
            {order.containsDemoItems ? <StatusPill label="Demo items" tone="pending" /> : null}
          </div>
          <h2 className="mt-2 font-mono text-2xl font-semibold text-admin-obsidian">{order.reference}</h2>
          <p className="mt-1 text-xs text-admin-muted">
            Submitted {formatDateTime(order.createdAt)} · Last updated {formatDateTime(order.updatedAt)}
          </p>
          {canAudit ? (
            <Link
              href={`/admin/audit?entityType=order&entityId=${order.id}`}
              className="mt-2 inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.14em] text-admin-charcoal hover:text-admin-wine"
            >
              <Icon name="history" className="h-3 w-3" /> View audit trail
            </Link>
          ) : null}
        </div>

        {canManage && order.allowedTransitions.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            {order.allowedTransitions.map((next) => (
              <button
                key={next}
                type="button"
                onClick={() => {
                  setTransitionNote('');
                  setDialogError(null);
                  setRestockItems(true);
                  setTargetStatus(next);
                }}
                className={`rounded-sm px-3.5 py-2 text-xs font-medium transition-colors ${
                  next === 'CANCELLED'
                    ? 'border border-admin-wine/30 bg-white text-admin-wine hover:bg-admin-wine/5'
                    : 'bg-admin-obsidian text-white hover:bg-admin-charcoal'
                }`}
              >
                {next === 'CONFIRMED'
                  ? 'Confirm order'
                  : next === 'FULFILLED'
                    ? 'Mark fulfilled'
                    : 'Cancel order'}
              </button>
            ))}
          </div>
        ) : order.allowedTransitions.length === 0 ? (
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-admin-subtle">
            Terminal status
          </span>
        ) : null}
      </section>

      <div className="grid min-w-0 gap-6 xl:grid-cols-[1.6fr_1fr]">
        {/* Line items */}
        <Panel kicker="Order Lines" title={`Items (${order.items.length})`}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-admin-line bg-admin-linen/45 font-mono text-[10px] uppercase tracking-[0.15em] text-admin-muted">
                  <th className="px-5 py-3 font-medium">Item</th>
                  <th className="px-3 py-3 font-medium">SKU</th>
                  <th className="px-3 py-3 text-right font-medium">Unit price</th>
                  <th className="px-3 py-3 text-right font-medium">Qty</th>
                  <th className="px-5 py-3 text-right font-medium">Line total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-admin-line">
                {order.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-5 py-3.5">
                      <Link
                        href={`/admin/store/products/${item.productId}`}
                        className="font-medium text-admin-obsidian hover:text-admin-wine"
                      >
                        {item.productName}
                      </Link>
                      <p className="text-[11px] text-admin-muted">{formatOptionValues(item.optionValues)}</p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 font-mono text-[11px] text-admin-charcoal">{item.sku}</td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono tabular-nums text-admin-charcoal">
                      {formatMoney(item.unitPrice, item.currency)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono tabular-nums text-admin-obsidian">
                      {item.quantity}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right font-mono font-medium tabular-nums text-admin-obsidian">
                      {formatMoney(item.lineTotal, item.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-2 border-t border-admin-line bg-admin-linen/30 px-5 py-4 text-xs">
            <div className="flex justify-between">
              <span className="text-admin-muted">Items subtotal</span>
              <span className="font-mono tabular-nums text-admin-obsidian">{formatMoney(order.itemsSubtotal, order.currency)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-admin-muted">Fulfilment charge</span>
              <span className="font-mono text-admin-muted">
                {order.fulfilmentCharge === null ? 'To be confirmed' : formatMoney(order.fulfilmentCharge, order.currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-admin-muted">Tax</span>
              <span className="font-mono text-admin-muted">
                {order.taxAmount === null ? 'To be confirmed' : formatMoney(order.taxAmount, order.currency)}
              </span>
            </div>
          </div>
          {order.payments.length > 0 ? (
            <div className="border-t border-admin-line px-5 py-4 text-xs">
              <h3 className="font-mono text-[10px] uppercase tracking-[0.14em] text-admin-muted">Paystack payments</h3>
              <ul className="mt-2 divide-y divide-admin-line">
                {order.payments.map((payment) => (
                  <li key={payment.reference} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5">
                    <span className="min-w-0">
                      <span className="block break-all font-mono text-[11px] text-admin-obsidian">{payment.reference}</span>
                      <span className="text-admin-muted">
                        {PAYMENT_RESULT[payment.status]}
                        {payment.channel ? ` · ${payment.channel.replace(/_/g, ' ')}` : ''} · {formatDateTime(payment.paidAt ?? payment.createdAt)}
                        {payment.isTest ? ' · Test, no real money' : ''}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums text-admin-obsidian">{formatMoney(payment.amount, payment.currency)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {order.emails.length > 0 ? (
            <div className="border-t border-admin-line px-5 py-4 text-xs">
              <h3 className="font-mono text-[10px] uppercase tracking-[0.14em] text-admin-muted">Emails</h3>
              <ul className="mt-2 divide-y divide-admin-line">
                {order.emails.map((email) => (
                  <li key={`${email.type}-${email.createdAt}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5">
                    <span className="min-w-0">
                      <span className="block text-admin-obsidian">{EMAIL_NAME[email.type] ?? email.type}</span>
                      <span className="break-words text-admin-muted">
                        {email.recipient ? `${email.recipient} · ` : ''}
                        {formatDateTime(email.deliveredAt ?? email.createdAt)}
                        {email.failure ? ` · ${email.failure}` : ''}
                      </span>
                    </span>
                    <span className={email.status === 'FAILED' ? 'text-admin-wine' : 'text-admin-obsidian'}>{EMAIL_RESULT[email.status]}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Panel>

        {/* Customer & fulfilment */}
        <div className="space-y-6">
          <Panel kicker="Customer" title="Contact & fulfilment">
            <dl className="divide-y divide-admin-line text-xs">
              <div className="px-5 py-3.5">
                <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-admin-muted">Name</dt>
                <dd className="mt-1 font-medium text-admin-obsidian">{order.contact.name}</dd>
              </div>
              <div className="px-5 py-3.5">
                <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-admin-muted">Email</dt>
                <dd className="mt-1 break-all font-mono text-admin-charcoal">
                  <a href={`mailto:${order.contact.email}`} className="hover:text-admin-wine hover:underline">{order.contact.email}</a>
                </dd>
              </div>
              <div className="px-5 py-3.5">
                <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-admin-muted">Phone</dt>
                <dd className="mt-1 font-mono text-admin-charcoal">
                  <a href={`tel:${order.contact.phone.replace(/[^+\d]/g, '')}`} className="hover:text-admin-wine hover:underline">{order.contact.phone}</a>
                </dd>
              </div>
              <div className="px-5 py-3.5">
                <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-admin-muted">Fulfilment</dt>
                <dd className="mt-1 text-admin-obsidian">{order.fulfilment.label}</dd>
                {addr ? (
                  <dd className="mt-1.5 leading-relaxed text-admin-muted">
                    {addr.line1}
                    {addr.line2 ? <br /> : null}
                    {addr.line2}
                    <br />
                    {[addr.locality, addr.administrativeArea, addr.postalCode].filter(Boolean).join(', ')}
                    {addr.countryCode ? ` (${addr.countryCode})` : ''}
                  </dd>
                ) : null}
              </div>
              {order.notes ? (
                <div className="px-5 py-3.5">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-admin-muted">Customer notes</dt>
                  <dd className="mt-1 whitespace-pre-wrap leading-relaxed text-admin-charcoal">{order.notes}</dd>
                </div>
              ) : null}
            </dl>
          </Panel>

          <Panel kicker="Operations" title="Fulfilment preparation">
            <div className="space-y-4 px-5 py-4">
              <p className="text-xs leading-relaxed text-admin-muted">
                Internal operational information only. Saving this note or recording a handover does not change the order lifecycle status.
              </p>

              {canManage ? (
                <div>
                  <label htmlFor="fulfilment-note" className="block text-xs font-medium text-admin-charcoal">
                    Internal fulfilment note
                  </label>
                  <textarea
                    id="fulfilment-note"
                    rows={4}
                    maxLength={2000}
                    value={fulfilmentNote}
                    onChange={(event) => setFulfilmentNote(event.target.value)}
                    placeholder="Packing, handover or follow-up details visible only to administrators"
                    className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={fulfilmentSaving}
                    onClick={() => void saveFulfilmentNote()}
                    className="mt-2 rounded-sm bg-admin-obsidian px-3.5 py-2 text-xs font-medium text-white hover:bg-admin-charcoal disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {fulfilmentSaving ? 'Saving...' : 'Save internal note'}
                  </button>
                </div>
              ) : (
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-admin-muted">Internal fulfilment note</p>
                  <p className="mt-1 whitespace-pre-wrap text-xs text-admin-charcoal">
                    {order.internalFulfilment.note || 'No internal note recorded.'}
                  </p>
                </div>
              )}

              <div className="border-t border-admin-line pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-admin-muted">Handover status</p>
                  <StatusPill
                    label={order.internalFulfilment.handoverStatus === 'RECORDED' ? 'Recorded' : 'Not recorded'}
                    tone={order.internalFulfilment.handoverStatus === 'RECORDED' ? 'positive' : 'pending'}
                  />
                </div>
                {order.internalFulfilment.handoverAt && order.internalFulfilment.handoverRecordedBy ? (
                  <p className="mt-2 text-xs text-admin-muted">
                    Recorded {formatDateTime(order.internalFulfilment.handoverAt)} by {order.internalFulfilment.handoverRecordedBy.label}
                  </p>
                ) : (
                  <p className="mt-2 text-xs text-admin-muted">No handover event has been recorded.</p>
                )}

                {canManage && order.internalFulfilment.handoverStatus === 'NOT_RECORDED' ? (
                  <div className="mt-3">
                    <label htmlFor="handover-note" className="block text-xs font-medium text-admin-charcoal">
                      Handover activity note (optional)
                    </label>
                    <textarea
                      id="handover-note"
                      rows={2}
                      maxLength={2000}
                      value={handoverNote}
                      onChange={(event) => setHandoverNote(event.target.value)}
                      placeholder="Internal record of what was handed over"
                      className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={handoverSaving}
                      onClick={() => void recordHandover()}
                      className="mt-2 rounded-sm border border-admin-line bg-white px-3.5 py-2 text-xs font-medium text-admin-charcoal hover:border-admin-obsidian disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {handoverSaving ? 'Recording...' : 'Record handover'}
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          </Panel>
        </div>
      </div>

      {/* Status History */}
      <Panel kicker="Order Lifecycle" title={`Status history (${order.history.length})`}>
        <ul className="divide-y divide-admin-line">
          {order.history.map((h) => (
            <li key={h.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3.5 text-xs">
              <div>
                <div className="flex items-center gap-2">
                  <StatusPill label={formatOrderStatus(h.status)} tone={orderTone(h.status)} />
                  <span className="font-mono text-[11px] text-admin-muted">by {h.changedBy}</span>
                </div>
                {h.note ? <p className="mt-1.5 text-admin-charcoal">{h.note}</p> : null}
              </div>
              <time className="font-mono text-[11px] text-admin-subtle">{formatDateTime(h.createdAt)}</time>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel kicker="Operations" title={`Fulfilment activity (${order.fulfilmentHistory.length})`}>
        {order.fulfilmentHistory.length ? (
          <ul className="divide-y divide-admin-line">
            {order.fulfilmentHistory.map((item) => (
              <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3.5 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <StatusPill
                      label={item.activityType === 'HANDOVER_RECORDED' ? 'Handover recorded' : 'Internal note updated'}
                      tone={item.activityType === 'HANDOVER_RECORDED' ? 'positive' : 'neutral'}
                    />
                    <span className="font-mono text-[11px] text-admin-muted">by {item.actorLabel}</span>
                  </div>
                  {item.note ? <p className="mt-1.5 whitespace-pre-wrap text-admin-charcoal">{item.note}</p> : null}
                </div>
                <time className="font-mono text-[11px] text-admin-subtle">{formatDateTime(item.createdAt)}</time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-5 py-4 text-xs text-admin-muted">No fulfilment activity has been recorded.</p>
        )}
      </Panel>

      {order.status === 'CANCELLED' && order.stockRestoration ? (
        <Panel kicker="Inventory" title="Stock restoration">
          {order.stockRestoration.restored ? (
            <ul className="divide-y divide-admin-line text-xs">
              {order.stockRestoration.items.map((r, i) => (
                <li key={`${r.sku}-${i}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <span className="font-mono text-admin-obsidian">{r.sku}</span>
                  <span className="font-mono tabular-nums text-emerald-800">+{r.quantity} returned</span>
                  <span className="font-mono text-[11px] text-admin-muted">
                    {r.restoredBy} · {formatDateTime(r.restoredAt)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-4 text-xs text-admin-muted">
              Reserved stock for this order was not returned to inventory. See the status history for the reason.
            </p>
          )}
        </Panel>
      ) : null}

      {/* Transition confirmation dialog */}
      {targetStatus ? (
        <AdminDialog open onClose={closeDialog} labelledBy="order-transition-title" describedBy="order-transition-desc" busy={submitting}>
          {cancelling ? (
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-admin-wine">Irreversible action</p>
          ) : null}
          <h3 id="order-transition-title" className="mt-1 font-display text-2xl font-semibold text-admin-obsidian">
            {cancelling ? 'Cancel this order?' : `Update status to ${formatOrderStatus(targetStatus)}?`}
          </h3>
          <p id="order-transition-desc" className="mt-2 text-xs leading-relaxed text-admin-muted">
            This moves <span className="font-mono text-admin-obsidian">{order.reference}</span> from{' '}
            <strong>{formatOrderStatus(order.status)}</strong> to <strong>{formatOrderStatus(targetStatus)}</strong> and records the change in
            order history and the audit trail.
            {cancelling || targetStatus === 'FULFILLED' ? ' This status is final and cannot be changed afterwards.' : ''}
          </p>

          {dialogError ? (
            <div role="alert" className="mt-4 rounded-sm border border-admin-wine/30 bg-admin-wine/5 px-3 py-2 text-xs text-admin-wine">
              {dialogError}
            </div>
          ) : null}

          <div className="mt-4 space-y-3">
            {cancelling ? (
              <label className="flex items-start gap-2 rounded-sm border border-admin-line bg-admin-linen/45 p-3 text-xs text-admin-charcoal">
                <input
                  type="checkbox"
                  checked={restockItems}
                  onChange={(e) => setRestockItems(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-admin-obsidian"
                />
                <span>
                  <span className="font-medium text-admin-obsidian">Return reserved stock to inventory</span>
                  <span className="mt-0.5 block text-admin-muted">
                    Checkout reserved{' '}
                    {order.items.reduce((sum, i) => sum + i.quantity, 0)} unit(s) for this order. They are restored exactly once and logged as{' '}
                    <span className="font-mono">order_cancelled</span> adjustments. Untick only if the goods cannot be resold.
                  </span>
                </span>
              </label>
            ) : null}
            <div>
              <label htmlFor="trans-note" className="block text-xs font-medium text-admin-charcoal">
                {noteRequired ? 'Reason stock is not restored *' : 'Internal note (optional)'}
              </label>
              <textarea
                id="trans-note"
                rows={2}
                required={noteRequired}
                maxLength={500}
                value={transitionNote}
                onChange={(e) => setTransitionNote(e.target.value)}
                placeholder={noteRequired ? 'e.g. Items damaged in storage' : 'Optional reason or fulfilment update'}
                className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={closeDialog}
              data-autofocus={cancelling ? true : undefined}
              className="rounded-sm border border-admin-line px-4 py-2 text-xs font-medium text-admin-charcoal hover:bg-admin-linen disabled:opacity-50"
            >
              {cancelling ? 'Keep order' : 'Cancel'}
            </button>
            <button
              type="button"
              disabled={submitting || (noteRequired && !transitionNote.trim())}
              onClick={executeTransition}
              className={`rounded-sm px-4 py-2 text-xs font-medium text-white disabled:opacity-60 ${
                cancelling ? 'bg-admin-wine hover:bg-admin-wine-deep' : 'bg-admin-obsidian hover:bg-admin-charcoal'
              }`}
            >
              {submitting ? 'Updating…' : cancelling ? 'Cancel order' : 'Confirm transition'}
            </button>
          </div>
        </AdminDialog>
      ) : null}

      {confirmingDelete ? (
        <AdminDialog open onClose={() => setConfirmingDelete(false)} labelledBy="delete-order-title" busy={deleting}>
          <h3 id="delete-order-title" className="font-display text-xl font-semibold text-admin-obsidian">
            Delete test order?
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-admin-charcoal">
            <span className="font-mono text-admin-obsidian">{order.reference}</span>, its payments, history and email records will be deleted. This cannot be undone.
          </p>
          {dialogError ? (
            <div role="alert" className="mt-4 rounded-sm border border-admin-wine/30 bg-admin-wine/5 px-3 py-2 text-xs text-admin-wine">
              {dialogError}
            </div>
          ) : null}
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
            <button
              type="button"
              data-autofocus
              disabled={deleting}
              onClick={() => setConfirmingDelete(false)}
              className="rounded-sm border border-admin-line px-4 py-2 text-xs font-medium text-admin-charcoal hover:bg-admin-linen disabled:opacity-50"
            >
              Keep order
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={deleteTestOrder}
              className="rounded-sm bg-admin-wine px-4 py-2 text-xs font-medium text-white hover:bg-admin-wine-deep disabled:opacity-60"
            >
              {deleting ? 'Deleting…' : 'Delete test order'}
            </button>
          </div>
        </AdminDialog>
      ) : null}
    </div>
  );
}
