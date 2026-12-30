'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { EmptyState, Panel, SkeletonLine, StatusPill } from '@/components/admin/AdminPrimitives';
import { useAdmin } from '@/components/admin/AdminProvider';
import { StatTile } from '@/components/admin/StatTile';
import { Icon } from '@/components/ui/Icon';
import {
  firstName,
  formatActivity,
  formatAuditAction,
  formatDateShort,
  formatDateTime,
  formatMoney,
  formatOptionValues,
  formatOrderStage,
  formatPaymentStatus,
  formatRole,
  orderStageTone
} from '@/lib/admin/format';
import type { AdminOverviewData } from '@/lib/admin/types';

export default function AdminOverviewPage() {
  const { admin } = useAdmin();
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/overview', {
        credentials: 'same-origin',
        cache: 'no-store'
      });
      const body = (await res.json().catch(() => null)) as {
        data?: AdminOverviewData;
        error?: { message?: string };
      } | null;
      if (!res.ok || !body?.data) {
        setError(body?.error?.message ?? 'Unable to load dashboard overview.');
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
        <SkeletonLine className="h-24 w-full" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SkeletonLine className="h-28" />
          <SkeletonLine className="h-28" />
          <SkeletonLine className="h-28" />
          <SkeletonLine className="h-28" />
        </div>
        <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
          <SkeletonLine className="h-72" />
          <SkeletonLine className="h-72" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <Panel>
        <EmptyState
          icon="alert"
          title="Overview unavailable"
          description={error ?? 'No overview data was returned.'}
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

  const { store, recentOrders, stockAlerts, recentActivity, divisions, auditAccess, recentAudit } = data;
  const { orders } = store;
  const variantLink = (level: string) => `/admin/store/inventory?stockStatus=${level}&variantStatus=active`;

  return (
    <div className="space-y-7">
      {/* Editorial welcome header */}
      <section className="flex flex-col justify-between gap-5 rounded-sm border border-admin-line bg-white px-6 py-6 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-admin-wine">
              Unique RoseJay Enterprises
            </span>
            <span className="text-admin-line">•</span>
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-admin-muted">
              {formatDateShort(data.generatedAt)}
            </span>
          </div>
          <h2 className="mt-2 font-display text-[32px] font-semibold leading-tight text-admin-obsidian sm:text-[36px]">
            Welcome back, {admin ? firstName(admin.fullName) : 'Administrator'}
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm text-admin-muted">
            {store.products.published} published product{store.products.published === 1 ? '' : 's'}, {store.products.drafts} draft. Select any figure to open the matching records.
            {orders.demoOrders > 0 ? ` ${orders.demoOrders} order${orders.demoOrders === 1 ? ' contains' : 's contain'} demonstration items.` : ''}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {admin ? <StatusPill label={formatRole(admin.role)} tone="wine" /> : null}
          <button
            type="button"
            onClick={load}
            className="rounded-sm border border-admin-line bg-admin-linen/70 px-3.5 py-2 text-xs font-medium text-admin-charcoal transition-colors hover:bg-admin-linen"
          >
            Refresh snapshot
          </button>
        </div>
      </section>

      <section aria-labelledby="orders-heading">
        <h2 id="orders-heading" className="font-display text-xl font-semibold text-admin-obsidian">Orders</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatTile label="New" value={orders.new} hint="Waiting for review" href="/admin/store/orders?stage=new" attention />
          <StatTile label="Awaiting payment" value={orders.awaitingPayment} hint="Payment requested, not recorded" href="/admin/store/orders?stage=awaiting_payment" attention />
          <StatTile label="Paid to process" value={orders.paidToProcess} hint="Recorded as paid, still open" href="/admin/store/orders?stage=paid_to_process" attention />
          <StatTile label="Preparing" value={orders.preparing} hint="Confirmed, not handed over" href="/admin/store/orders?stage=preparing" />
          <StatTile label="Handed over" value={orders.handedOver} hint="Handover recorded, still open" href="/admin/store/orders?stage=handed_over" />
          <StatTile label="Fulfilled" value={orders.fulfilled} hint="Completed by an administrator" href="/admin/store/orders?stage=fulfilled" />
          <StatTile label="Cancelled" value={orders.cancelled} hint="Cancelled orders" href="/admin/store/orders?stage=cancelled" />
          <StatTile label="Total orders" value={orders.total} hint="All orders ever placed" href="/admin/store/orders" />
        </div>
        <p className="mt-2.5 text-[11px] leading-relaxed text-admin-muted">
          The two payment figures overlap with the stages. Courier delivery and failed checkouts are not recorded by the system, so they are not counted.
        </p>
      </section>

      <section aria-labelledby="stock-heading">
        <h2 id="stock-heading" className="font-display text-xl font-semibold text-admin-obsidian">Stock</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatTile label="Out of stock variants" value={store.variants.outOfStock} hint={`Of ${store.variants.total} active variants`} href={variantLink('out_of_stock')} attention />
          <StatTile label="Low stock variants" value={store.variants.lowStock} hint={`1 to ${store.lowStockThreshold} units left`} href={variantLink('low_stock')} attention />
          <StatTile label="Out of stock products" value={store.productStock.outOfStock} hint="No units in any active variant" href="/admin/store?stockStatus=out_of_stock" attention />
          <StatTile label="Low stock products" value={store.productStock.lowStock} hint={`1 to ${store.lowStockThreshold} units in total`} href="/admin/store?stockStatus=low_stock" attention />
        </div>
      </section>

      {/* Primary grid: recent order requests + business divisions */}
      <div className="grid min-w-0 gap-6 xl:grid-cols-[1.65fr_1fr]">
        <Panel
          kicker="Store Activity"
          title="Recent order requests"
          action={
            <Link
              href="/admin/store/orders"
              className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-admin-charcoal hover:text-admin-wine"
            >
              All orders
              <Icon name="arrow-right" className="h-3 w-3" />
            </Link>
          }
        >
          {recentOrders.length === 0 ? (
            <EmptyState
              icon="bag"
              title="No order requests yet"
              description="Order requests submitted through the Store checkout will appear here. No payment is taken online."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-admin-line bg-admin-linen/45 font-mono text-[10px] uppercase tracking-[0.15em] text-admin-muted">
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Reference</th>
                    <th className="whitespace-nowrap px-3 py-3 font-medium">Customer</th>
                    <th className="whitespace-nowrap px-3 py-3 font-medium">Stage</th>
                    <th className="whitespace-nowrap px-3 py-3 font-medium">Payment</th>
                    <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-admin-line">
                  {recentOrders.map((order) => (
                    <tr key={order.reference} className="transition-colors hover:bg-admin-linen/30">
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <Link
                          href={`/admin/store/orders/${order.reference}`}
                          className="font-mono font-medium text-admin-obsidian hover:text-admin-wine"
                        >
                          {order.reference}
                        </Link>
                        {order.containsDemoItems ? (
                          <span className="ml-1.5 rounded-sm bg-admin-beige/55 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-admin-charcoal">
                            Demo
                          </span>
                        ) : null}
                        <p className="mt-0.5 font-mono text-[11px] text-admin-muted">{formatDateShort(order.createdAt)}</p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5">
                        <p className="font-medium text-admin-obsidian">{order.contactName}</p>
                        <p className="text-[11px] text-admin-muted">
                          {order.itemCount} item{order.itemCount === 1 ? '' : 's'}
                          {order.countryCode ? ` · ${order.countryCode}` : ''}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5">
                        <StatusPill label={formatOrderStage(order.stage)} tone={orderStageTone(order.stage)} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-admin-muted">
                        {formatPaymentStatus(order.paymentStatus)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono tabular-nums text-admin-obsidian">
                        {formatMoney(order.itemsSubtotal, order.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel kicker="Store Activity" title="Latest events">
          {recentActivity.length === 0 ? (
            <EmptyState icon="history" title="No activity yet" description="New orders, status changes, handovers and stock adjustments will appear here." />
          ) : (
            <ul className="divide-y divide-admin-line">
              {recentActivity.map((entry) => (
                <li key={entry.id} className="flex items-start justify-between gap-4 px-5 py-3 text-xs">
                  <div className="min-w-0">
                    <Link
                      href={entry.type === 'stock' ? `/admin/store/inventory?q=${encodeURIComponent(entry.sku ?? '')}` : `/admin/store/orders/${entry.orderReference}`}
                      className="break-words font-medium text-admin-obsidian hover:text-admin-wine"
                    >
                      {formatActivity(entry)}
                    </Link>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-admin-muted">{entry.actorLabel === 'system' ? 'Store checkout' : entry.actorLabel}</p>
                  </div>
                  <time dateTime={entry.createdAt} className="shrink-0 font-mono text-[10px] text-admin-muted">
                    {formatDateTime(entry.createdAt)}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel
        kicker="Inventory"
        title="Needs restocking"
        action={
          <Link
            href="/admin/store/inventory"
            className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-admin-charcoal hover:text-admin-wine"
          >
            All inventory
            <Icon name="arrow-right" className="h-3 w-3" />
          </Link>
        }
      >
        {stockAlerts.length === 0 ? (
          <EmptyState
            icon="bag"
            title={store.variants.total === 0 ? 'No active variants' : 'Nothing is low or out of stock'}
            description={store.variants.total === 0 ? 'Add products and variants to track stock.' : `Every active variant has more than ${store.lowStockThreshold} units.`}
          />
        ) : (
          <ul className="grid lg:grid-cols-2">
            {stockAlerts.map((alert) => (
              <li key={alert.variantId} className="flex items-center justify-between gap-4 border-b border-admin-line px-5 py-3 text-xs">
                <div className="min-w-0">
                  <Link href={`/admin/store/products/${alert.productId}`} className="font-medium text-admin-obsidian hover:text-admin-wine">
                    {alert.productName}
                  </Link>
                  <p className="mt-0.5 text-[11px] text-admin-muted">
                    {formatOptionValues(alert.optionValues)} ·{' '}
                    <Link href={`/admin/store/inventory?q=${encodeURIComponent(alert.sku)}`} className="font-mono underline decoration-admin-line underline-offset-2 hover:text-admin-wine">
                      {alert.sku}
                    </Link>
                    {alert.isPublished ? '' : ' · Draft'}
                  </p>
                </div>
                <StatusPill
                  label={alert.stockQuantity === 0 ? 'Out of stock' : `${alert.stockQuantity} left`}
                  tone={alert.stockQuantity === 0 ? 'negative' : 'pending'}
                />
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <div className="grid min-w-0 gap-6 xl:grid-cols-2">
        {/* Business divisions */}
        <Panel kicker="Enterprise Scope" title="Business divisions">
          <div className="divide-y divide-admin-line">
            {divisions.map((div) => {
              const target = `/admin/${div.key}`;
              const icon = div.key === 'store' ? 'bag' : div.key === 'hotels' ? 'bed' : 'building';
              return (
                <Link
                  key={div.key}
                  href={target}
                  className="group block px-5 py-4 transition-colors hover:bg-admin-linen/35"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-admin-line bg-admin-linen text-admin-charcoal">
                        <Icon name={icon} className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-admin-obsidian group-hover:text-admin-wine">
                          {div.name}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-admin-muted">{div.summary}</p>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 pl-11">
                    <StatusPill
                      label={div.operationalStatus === 'demo_catalogue' ? 'Live demo' : div.operationalStatus === 'listings_live' ? 'Listings live' : 'Showcase only'}
                      tone={div.operationalStatus === 'demo_catalogue' ? 'pending' : div.operationalStatus === 'listings_live' ? 'positive' : 'neutral'}
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        </Panel>

        <Panel
          kicker={auditAccess ? 'Audit Trail' : 'Workspace Shortcuts'}
          title={auditAccess ? 'Recent admin activity' : 'Quick access'}
          action={
            auditAccess ? (
              <Link
                href="/admin/audit"
                className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-admin-charcoal hover:text-admin-wine"
              >
                Full log
                <Icon name="arrow-right" className="h-3 w-3" />
              </Link>
            ) : undefined
          }
        >
          {auditAccess ? (
            recentAudit.length === 0 ? (
              <EmptyState
                icon="shield"
                title="No activity recorded"
                description="Sign-ins, provisioning events, and role updates will appear here automatically."
              />
            ) : (
              <ul className="divide-y divide-admin-line">
                {recentAudit.map((entry) => (
                  <li key={entry.id} className="flex items-start justify-between gap-4 px-5 py-3.5 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-admin-obsidian">{formatAuditAction(entry.action)}</p>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-admin-muted">
                        {entry.actorLabel}
                      </p>
                    </div>
                    <time className="shrink-0 font-mono text-[10px] text-admin-subtle">
                      {formatDateTime(entry.createdAt)}
                    </time>
                  </li>
                ))}
              </ul>
            )
          ) : (
            <div className="space-y-3 p-5">
              <p className="text-xs leading-relaxed text-admin-muted">
                Administrative audit logs and user management are restricted to <span className="font-medium text-admin-charcoal">Super Admin</span> accounts.
              </p>
              <div className="grid gap-2 pt-2">
                <Link
                  href="/admin/store"
                  className="flex items-center justify-between rounded-sm border border-admin-line px-3.5 py-2.5 text-xs font-medium text-admin-obsidian hover:bg-admin-linen"
                >
                  Inspect Store catalogue &amp; orders
                  <Icon name="arrow-right" className="h-3.5 w-3.5 text-admin-muted" />
                </Link>
                <Link
                  href="/store"
                  className="flex items-center justify-between rounded-sm border border-admin-line px-3.5 py-2.5 text-xs font-medium text-admin-obsidian hover:bg-admin-linen"
                >
                  Open public Storefront
                  <Icon name="external-link" className="h-3.5 w-3.5 text-admin-muted" />
                </Link>
              </div>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
