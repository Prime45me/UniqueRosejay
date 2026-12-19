'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { EmptyState, Panel, SkeletonLine, StatusPill } from '@/components/admin/AdminPrimitives';
import { Icon } from '@/components/ui/Icon';
import { formatDateShort, formatMoney, formatOrderStatus, formatPaymentStatus } from '@/lib/admin/format';
import type { AdminStoreSummaryData } from '@/lib/admin/types';

export default function AdminStorePage() {
  const [data, setData] = useState<AdminStoreSummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/store/summary', { credentials: 'same-origin', cache: 'no-store' });
      const body = (await res.json().catch(() => null)) as {
        data?: AdminStoreSummaryData;
        error?: { message?: string };
      } | null;
      if (!res.ok || !body?.data) {
        setError(body?.error?.message ?? 'Unable to load Store data.');
        return;
      }
      setData(body.data);
    } catch {
      setError('Could not reach the administration API.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonLine className="h-20" />
        <SkeletonLine className="h-72" />
        <SkeletonLine className="h-64" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <Panel>
        <EmptyState
          icon="alert"
          title="Store summary unavailable"
          description={error ?? 'No data returned.'}
          action={
            <button
              type="button"
              onClick={load}
              className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white hover:bg-admin-charcoal"
            >
              Retry
            </button>
          }
        />
      </Panel>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-sm border border-admin-line bg-white px-6 py-5">
        <div>
          <div className="flex items-center gap-2.5">
            <StatusPill label="Read-only preview" tone="pending" />
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-admin-muted">
              PostgreSQL Store schema
            </span>
          </div>
          <p className="mt-2 max-w-2xl text-sm text-admin-muted">
            Live catalogue records and submitted order requests. Product editing, stock adjustments and order status transitions will be added in the next Store Operations milestone.
          </p>
        </div>
        <Link
          href="/store"
          className="inline-flex items-center gap-2 rounded-sm border border-admin-line bg-admin-linen/60 px-3.5 py-2 text-xs font-medium text-admin-obsidian hover:bg-admin-linen"
        >
          View public Store
          <Icon name="external-link" className="h-3.5 w-3.5 text-admin-muted" />
        </Link>
      </div>

      <Panel kicker="Catalogue" title={`Products (${data.products.length})`}>
        {data.products.length === 0 ? (
          <EmptyState icon="bag" title="No products found" description="No Store products are currently recorded in PostgreSQL." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-admin-line bg-admin-linen/45 font-mono text-[10px] uppercase tracking-[0.15em] text-admin-muted">
                  <th className="px-5 py-3 font-medium">Product</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">Visibility</th>
                  <th className="px-4 py-3 text-right font-medium">Variants</th>
                  <th className="px-4 py-3 text-right font-medium">Stock</th>
                  <th className="px-5 py-3 text-right font-medium">Base price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-admin-line">
                {data.products.map((p) => (
                  <tr key={p.id} className="hover:bg-admin-linen/25">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-admin-obsidian">{p.name}</p>
                      <p className="font-mono text-[11px] text-admin-subtle">{p.slug}</p>
                    </td>
                    <td className="px-4 py-3.5 text-admin-charcoal">
                      {p.groupName ? <span className="text-admin-muted">{p.groupName} / </span> : null}
                      {p.categoryName}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusPill label={p.isPublished ? 'Published' : 'Draft'} tone={p.isPublished ? 'positive' : 'neutral'} />
                        {p.isDemo ? <StatusPill label="Demo" tone="pending" /> : null}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-admin-charcoal">{p.variantCount}</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-admin-charcoal">{p.stockUnits}</td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-admin-obsidian">
                      {formatMoney(p.basePrice, p.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel kicker="Orders" title={`Order requests (${data.orders.length})`}>
        {data.orders.length === 0 ? (
          <EmptyState
            icon="clock"
            title="No order requests submitted"
            description="Orders placed through /store/checkout will appear here for review once submitted."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-admin-line bg-admin-linen/45 font-mono text-[10px] uppercase tracking-[0.15em] text-admin-muted">
                  <th className="px-5 py-3 font-medium">Reference</th>
                  <th className="px-4 py-3 font-medium">Contact</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Payment</th>
                  <th className="px-4 py-3 font-medium">Fulfilment</th>
                  <th className="px-4 py-3 text-right font-medium">Subtotal</th>
                  <th className="px-5 py-3 text-right font-medium">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-admin-line">
                {data.orders.map((o) => (
                  <tr key={o.reference} className="hover:bg-admin-linen/25">
                    <td className="px-5 py-3.5">
                      <span className="font-mono font-medium text-admin-obsidian">{o.reference}</span>
                      {o.containsDemoItems ? (
                        <span className="ml-2 rounded-sm bg-admin-beige/55 px-1.5 py-0.5 font-mono text-[9px] uppercase text-admin-charcoal">
                          Demo
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-admin-obsidian">{o.contactName}</p>
                      {o.contactEmail ? <p className="font-mono text-[11px] text-admin-muted">{o.contactEmail}</p> : null}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusPill
                        label={formatOrderStatus(o.status)}
                        tone={o.status === 'PENDING_REVIEW' ? 'pending' : o.status === 'CANCELLED' ? 'negative' : 'positive'}
                      />
                    </td>
                    <td className="px-4 py-3.5 text-admin-muted">{formatPaymentStatus(o.paymentStatus)}</td>
                    <td className="px-4 py-3.5 capitalize text-admin-charcoal">
                      {o.fulfilmentMethod}
                      {o.countryCode ? ` · ${o.countryCode}` : ''}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-admin-obsidian">
                      {formatMoney(o.itemsSubtotal, o.currency)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-[11px] text-admin-muted">
                      {formatDateShort(o.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel kicker="Configuration" title="Fulfilment methods">
        <ul className="divide-y divide-admin-line">
          {data.fulfilmentMethods.map((m) => (
            <li key={m.code} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs">
              <div>
                <p className="font-medium text-admin-obsidian">{m.label}</p>
                <p className="font-mono text-[11px] text-admin-muted">
                  {m.code} · {m.requiresAddress ? 'Address required' : 'No delivery address required'}
                </p>
              </div>
              <StatusPill label={m.isEnabled ? 'Enabled' : 'Disabled'} tone={m.isEnabled ? 'positive' : 'neutral'} />
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
