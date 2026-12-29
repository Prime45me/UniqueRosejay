'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { FeedbackBanner, apiErrorMessage } from '@/components/admin/AdminDialog';
import { EmptyState, Panel, SkeletonLine } from '@/components/admin/AdminPrimitives';
import { useAdmin } from '@/components/admin/AdminProvider';
import { ExportButton } from '@/components/admin/ExportButton';
import { StoreSubNav } from '@/components/admin/StoreSubNav';
import { ORDER_STAGE_OPTIONS, formatDateTime, formatMoney, formatPaymentStatus, formatStockReason } from '@/lib/admin/format';
import type { AdminStoreReport } from '@/lib/admin/types';

const inputClass = 'mt-1 block w-full rounded-sm border border-admin-line bg-white px-3 py-2 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none';

function Row({ label, value, href }: { label: ReactNode; value: ReactNode; href?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-5 py-3 text-xs">
      <dt className="text-admin-charcoal">
        {href ? (
          <Link href={href} className="underline decoration-admin-line underline-offset-4 hover:text-admin-wine">
            {label}
          </Link>
        ) : (
          label
        )}
      </dt>
      <dd className="shrink-0 font-mono tabular-nums text-admin-obsidian">{value}</dd>
    </div>
  );
}

const Demo = () => (
  <span className="ml-1.5 rounded-sm bg-admin-beige/55 px-1.5 py-0.5 font-mono text-[9px] uppercase text-admin-charcoal">Demo</span>
);

export default function AdminReportsPage() {
  const { hasPermission } = useAdmin();
  const canExportCustomers = hasPermission('orders:manage');

  const [draft, setDraft] = useState({ from: '', to: '' });
  const [range, setRange] = useState({ from: '', to: '' });
  const [includeCustomer, setIncludeCustomer] = useState(false);
  const [report, setReport] = useState<AdminStoreReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'positive' | 'negative'; text: string } | null>(null);
  const exportFailed = (text: string) => setFeedback({ tone: 'negative', text });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams(Object.entries(range).filter(([, value]) => value));
      const res = await fetch(`/api/admin/store/reports/summary?${params.toString()}`, { credentials: 'same-origin', cache: 'no-store' });
      const body = (await res.json().catch(() => null)) as { data?: AdminStoreReport } | null;
      if (!res.ok || !body?.data) {
        setError(apiErrorMessage(body, 'Unable to load the report.'));
        return;
      }
      setReport(body.data);
    } catch {
      setError('Could not reach the administration API.');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    void load();
  }, [load]);

  const rangeQuery = new URLSearchParams(Object.entries(range).filter(([, value]) => value)).toString();
  const ordersHref = (stage: string) => `/admin/store/orders?stage=${stage}${rangeQuery ? `&${rangeQuery}` : ''}`;

  return (
    <div className="space-y-6">
      <StoreSubNav />
      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <Panel>
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            setRange(draft);
          }}
          className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:flex-wrap sm:items-end"
        >
          <label className="text-xs font-medium text-admin-charcoal">
            From
            <input type="date" value={draft.from} max={draft.to || undefined} onChange={(e) => setDraft({ ...draft, from: e.target.value })} className={inputClass} />
          </label>
          <label className="text-xs font-medium text-admin-charcoal">
            To
            <input type="date" value={draft.to} min={draft.from || undefined} onChange={(e) => setDraft({ ...draft, to: e.target.value })} className={inputClass} />
          </label>
          <button type="submit" className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white hover:bg-admin-charcoal">
            Apply dates
          </button>
          {range.from || range.to ? (
            <button
              type="button"
              onClick={() => {
                setDraft({ from: '', to: '' });
                setRange({ from: '', to: '' });
              }}
              className="py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-admin-wine hover:underline"
            >
              All dates
            </button>
          ) : null}
          <p className="text-[11px] leading-relaxed text-admin-muted sm:ml-auto sm:max-w-xs">
            Dates cover whole days in UTC. They apply to orders and stock movements, not to current stock.
          </p>
        </form>
      </Panel>

      {loading ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <SkeletonLine className="h-64" />
          <SkeletonLine className="h-64" />
        </div>
      ) : error || !report ? (
        <Panel>
          <EmptyState
            icon="alert"
            title="Report unavailable"
            description={error ?? 'No report was returned.'}
            action={
              <button type="button" onClick={load} className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white hover:bg-admin-charcoal">
                Retry
              </button>
            }
          />
        </Panel>
      ) : (
        <>
          <div className="grid min-w-0 gap-6 lg:grid-cols-2">
            <Panel
              kicker="Orders"
              title={`${report.orders.total} order${report.orders.total === 1 ? '' : 's'}`}
              action={<ExportButton kind="orders" params={{ ...range, includeCustomer: String(includeCustomer) }} onError={exportFailed} />}
            >
              {report.orders.total === 0 ? (
                <EmptyState
                  icon="clock"
                  title="No orders in this period"
                  description={range.from || range.to ? 'Choose other dates to see more.' : 'Orders placed through the Store will be summarised here.'}
                />
              ) : (
                <>
                  <dl className="divide-y divide-admin-line">
                    {ORDER_STAGE_OPTIONS.map(({ value, label }) => (
                      <Row key={value} label={label} value={report.orders.byStage[value]} href={ordersHref(value)} />
                    ))}
                  </dl>
                  <p className="border-t border-admin-line bg-admin-linen/45 px-5 py-2.5 font-mono text-[10px] uppercase tracking-[0.15em] text-admin-muted">
                    Payment status as recorded
                  </p>
                  <dl className="divide-y divide-admin-line border-t border-admin-line">
                    {report.orders.byPaymentStatus.map((p) => (
                      <Row key={p.paymentStatus} label={formatPaymentStatus(p.paymentStatus)} value={p.count} />
                    ))}
                  </dl>
                </>
              )}
              {canExportCustomers ? (
                <label className="flex items-start gap-2.5 border-t border-admin-line px-5 py-3.5 text-xs text-admin-charcoal">
                  <input type="checkbox" checked={includeCustomer} onChange={(e) => setIncludeCustomer(e.target.checked)} className="mt-0.5" />
                  <span>
                    Include customer names, emails and phone numbers in the export
                    <span className="mt-0.5 block text-[11px] text-admin-muted">Store the file safely and delete it when finished.</span>
                  </span>
                </label>
              ) : (
                <p className="border-t border-admin-line px-5 py-3 text-[11px] text-admin-muted">
                  Your export leaves out customer contact details. A super admin can include them.
                </p>
              )}
            </Panel>

            <Panel kicker="Orders" title="Requested value">
              {report.orders.requestedValues.length === 0 ? (
                <EmptyState icon="bag" title="Nothing requested in this period" description="Order values appear here once orders are placed." />
              ) : (
                <dl className="divide-y divide-admin-line">
                  {report.orders.requestedValues.map((v) => (
                    <div key={`${v.currency}-${v.isDemo}`} className="px-5 py-3.5">
                      <dt className="text-xs text-admin-muted">
                        {v.orderCount} order{v.orderCount === 1 ? '' : 's'} in {v.currency}
                        {v.isDemo ? <Demo /> : null}
                      </dt>
                      <dd className="mt-1 font-mono text-xl font-medium tabular-nums text-admin-obsidian">{formatMoney(v.amount, v.currency)}</dd>
                      {v.cancelledCount > 0 ? (
                        <dd className="mt-1 text-[11px] text-admin-muted">
                          Not included: {v.cancelledCount} cancelled, {formatMoney(v.cancelledAmount, v.currency)}
                        </dd>
                      ) : null}
                    </div>
                  ))}
                </dl>
              )}
              <p className="border-t border-admin-line bg-admin-linen/30 px-5 py-3.5 text-[11px] leading-relaxed text-admin-charcoal">
                <strong className="font-semibold">This is not revenue.</strong> It is the item total customers asked for, before delivery and tax. No
                payment provider is connected, so payments cannot be verified and no revenue is reported.
              </p>
            </Panel>
          </div>

          <div className="grid min-w-0 gap-6 lg:grid-cols-2">
            <Panel kicker="Orders" title="Most requested products">
              {report.topProducts.length === 0 ? (
                <EmptyState icon="bag" title="No products requested in this period" description="Cancelled orders are not counted." />
              ) : (
                <dl className="divide-y divide-admin-line">
                  {report.topProducts.map((p) => (
                    <Row
                      key={p.productId}
                      href={`/admin/store/products/${p.productId}`}
                      label={
                        <>
                          {p.name}
                          {p.isDemo ? <Demo /> : null}
                        </>
                      }
                      value={`${p.units} unit${p.units === 1 ? '' : 's'} · ${p.orders} order${p.orders === 1 ? '' : 's'}`}
                    />
                  ))}
                </dl>
              )}
            </Panel>

            <Panel kicker="Inventory" title="Stock movements">
              {report.stockMovements.length === 0 ? (
                <EmptyState icon="history" title="No stock adjustments in this period" description="Restocks, corrections and cancelled-order returns appear here." />
              ) : (
                <dl className="divide-y divide-admin-line">
                  {report.stockMovements.map((m) => (
                    <Row key={m.reason} label={`${formatStockReason(m.reason)} (${m.entries})`} value={`+${m.added} / −${m.removed}`} />
                  ))}
                </dl>
              )}
              <p className="border-t border-admin-line px-5 py-3 text-[11px] text-admin-muted">
                Units reserved when a customer places an order are part of the order, so they are not listed here.
              </p>
            </Panel>
          </div>

          <div className="grid min-w-0 gap-6 lg:grid-cols-2">
            <Panel kicker="Current position" title="Inventory" action={<ExportButton kind="inventory" onError={exportFailed} />}>
              <dl className="divide-y divide-admin-line">
                <Row label="Units in stock" value={report.inventory.variants.totalUnits} />
                <Row label="Active variants" value={report.inventory.variants.total} href="/admin/store/inventory?variantStatus=active" />
                <Row
                  label={`Low stock variants (1–${report.inventory.lowStockThreshold})`}
                  value={report.inventory.variants.lowStock}
                  href="/admin/store/inventory?stockStatus=low_stock&variantStatus=active"
                />
                <Row
                  label="Out of stock variants"
                  value={report.inventory.variants.outOfStock}
                  href="/admin/store/inventory?stockStatus=out_of_stock&variantStatus=active"
                />
              </dl>
            </Panel>

            <Panel kicker="Current position" title="Products" action={<ExportButton kind="products" onError={exportFailed} />}>
              <dl className="divide-y divide-admin-line">
                <Row label="Published" value={report.inventory.catalogue.published} href="/admin/store?status=published" />
                <Row label="Draft" value={report.inventory.catalogue.drafts} href="/admin/store?status=draft" />
                <Row label="Archived" value={report.inventory.catalogue.archived} href="/admin/store?status=archived" />
                <Row label="Low stock products" value={report.inventory.products.lowStock} href="/admin/store?stockStatus=low_stock" />
                <Row label="Out of stock products" value={report.inventory.products.outOfStock} href="/admin/store?stockStatus=out_of_stock" />
              </dl>
            </Panel>
          </div>

          <p className="font-mono text-[10px] text-admin-subtle">Generated {formatDateTime(report.generatedAt)}. Exports are recorded in the audit log.</p>
        </>
      )}
    </div>
  );
}
