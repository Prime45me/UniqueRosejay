'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { EmptyState, Panel, SkeletonLine, StatusPill } from '@/components/admin/AdminPrimitives';
import { useAdmin } from '@/components/admin/AdminProvider';
import { Icon } from '@/components/ui/Icon';
import {
  firstName,
  formatAuditAction,
  formatDateShort,
  formatDateTime,
  formatMoney,
  formatOrderStatus,
  formatPaymentStatus,
  formatRole
} from '@/lib/admin/format';
import type { AdminOverviewData } from '@/lib/admin/types';

function orderStatusTone(status: string): 'pending' | 'positive' | 'negative' | 'neutral' {
  if (status === 'PENDING_REVIEW') return 'pending';
  if (status === 'CONFIRMED' || status === 'FULFILLED') return 'positive';
  if (status === 'CANCELLED') return 'negative';
  return 'neutral';
}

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

  const { store, recentOrders, catalogueSnapshot, divisions, auditAccess, recentAudit } = data;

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
            Live snapshot of PostgreSQL-backed Store activity and division readiness. Demonstration catalogue records are explicitly labelled; Hotels and Apartments remain showcase only.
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

      {/* Honest KPI strip derived strictly from PostgreSQL */}
      <section aria-label="Store metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-sm border border-admin-line bg-white p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-admin-muted">Published Products</p>
          <p className="mt-3 font-mono text-[30px] font-medium leading-none tabular-nums text-admin-obsidian">
            {store.products.published}
          </p>
          <p className="mt-2.5 text-xs text-admin-muted">
            {store.products.drafts} draft · {store.categories.leaf} categories ({store.categories.groups} groups)
          </p>
        </div>

        <div className="rounded-sm border border-admin-line bg-white p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-admin-muted">Order Requests</p>
          <p className="mt-3 font-mono text-[30px] font-medium leading-none tabular-nums text-admin-obsidian">
            {store.orders.total}
          </p>
          <p className="mt-2.5 text-xs text-admin-muted">
            {store.orders.pendingReview} pending review · {store.orders.demoOrders} demo
          </p>
        </div>

        <div className="rounded-sm border border-admin-line bg-white p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-admin-muted">Variant Stock Units</p>
          <p className="mt-3 font-mono text-[30px] font-medium leading-none tabular-nums text-admin-obsidian">
            {store.variants.totalUnits}
          </p>
          <p className="mt-2.5 text-xs text-admin-muted">
            {store.variants.lowStock} low stock · {store.variants.outOfStock} out of stock
          </p>
        </div>

        <div className="rounded-sm border border-admin-line bg-white p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-admin-muted">
            Requested Subtotal
          </p>
          {store.orders.requestedSubtotalsByCurrency.length === 0 ? (
            <>
              <p className="mt-3 font-mono text-[30px] font-medium leading-none tabular-nums text-admin-subtle">—</p>
              <p className="mt-2.5 text-xs text-admin-muted">No order requests submitted yet</p>
            </>
          ) : (
            <>
              <div className="mt-3 space-y-1">
                {store.orders.requestedSubtotalsByCurrency.map((row) => (
                  <p key={row.currency} className="font-mono text-[26px] font-medium leading-none tabular-nums text-admin-obsidian">
                    {formatMoney(row.amount, row.currency)}
                  </p>
                ))}
              </div>
              <p className="mt-2.5 text-xs text-admin-muted">
                Unpaid request value (no live payments)
              </p>
            </>
          )}
        </div>
      </section>

      {/* Primary grid: recent order requests + business divisions */}
      <div className="grid min-w-0 gap-6 xl:grid-cols-[1.65fr_1fr]">
        <Panel
          kicker="Store Activity"
          title="Recent order requests"
          action={
            <Link
              href="/admin/store"
              className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-admin-charcoal hover:text-admin-wine"
            >
              Open Store view
              <Icon name="arrow-right" className="h-3 w-3" />
            </Link>
          }
        >
          {recentOrders.length === 0 ? (
            <EmptyState
              icon="bag"
              title="No order requests yet"
              description="Order requests submitted through the Store checkout will appear here. Payment processing is not enabled in this phase."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-admin-line bg-admin-linen/45 font-mono text-[10px] uppercase tracking-[0.15em] text-admin-muted">
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Reference</th>
                    <th className="whitespace-nowrap px-3 py-3 font-medium">Customer</th>
                    <th className="whitespace-nowrap px-3 py-3 font-medium">Status</th>
                    <th className="whitespace-nowrap px-3 py-3 font-medium">Payment</th>
                    <th className="whitespace-nowrap px-3 py-3 text-right font-medium">Subtotal</th>
                    <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Date</th>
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
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5">
                        <p className="font-medium text-admin-obsidian">{order.contactName}</p>
                        <p className="text-[11px] text-admin-muted">
                          {order.itemCount} item{order.itemCount === 1 ? '' : 's'}
                          {order.countryCode ? ` · ${order.countryCode}` : ''}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5">
                        <StatusPill label={formatOrderStatus(order.status)} tone={orderStatusTone(order.status)} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-admin-muted">
                        {formatPaymentStatus(order.paymentStatus)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono tabular-nums text-admin-obsidian">
                        {formatMoney(order.itemsSubtotal, order.currency)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-[11px] text-admin-muted">
                        {formatDateShort(order.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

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
                      label={div.operationalStatus === 'demo_catalogue' ? 'Live demo' : 'Showcase only'}
                      tone={div.operationalStatus === 'demo_catalogue' ? 'pending' : 'neutral'}
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        </Panel>
      </div>

      {/* Bottom grid: Catalogue snapshot + Audit / Shortcuts */}
      <div className="grid min-w-0 gap-6 xl:grid-cols-[1.25fr_1fr]">
        <Panel
          kicker="Catalogue"
          title="Product snapshot"
          action={
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-admin-muted">
              {store.carts.cartsWithItems} non-empty cart{store.carts.cartsWithItems === 1 ? '' : 's'}
            </span>
          }
        >
          {catalogueSnapshot.length === 0 ? (
            <EmptyState
              icon="image"
              title="No products in database"
              description="Populate the catalogue before managing Store inventory."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-admin-line bg-admin-linen/45 font-mono text-[10px] uppercase tracking-[0.15em] text-admin-muted">
                    <th className="px-5 py-2.5 font-medium">Product</th>
                    <th className="px-4 py-2.5 font-medium">State</th>
                    <th className="px-4 py-2.5 text-right font-medium">Units</th>
                    <th className="px-5 py-2.5 text-right font-medium">Base price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-admin-line">
                  {catalogueSnapshot.map((prod) => (
                    <tr key={prod.id} className="hover:bg-admin-linen/25">
                      <td className="px-5 py-3">
                        <Link
                          href={`/admin/store/products/${prod.id}`}
                          className="font-medium text-admin-obsidian hover:text-admin-wine"
                        >
                          {prod.name}
                        </Link>
                        <p className="text-[11px] text-admin-muted">
                          {prod.categoryName} · {prod.variantCount} variant{prod.variantCount === 1 ? '' : 's'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill
                          label={prod.isPublished ? 'Published' : 'Draft'}
                          tone={prod.isPublished ? 'positive' : 'neutral'}
                        />
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-admin-charcoal">
                        {prod.stockUnits}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-admin-obsidian">
                        {formatMoney(prod.basePrice, prod.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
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
