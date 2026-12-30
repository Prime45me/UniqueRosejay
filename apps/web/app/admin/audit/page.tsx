'use client';

import Link from 'next/link';
import { Fragment, useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiErrorMessage } from '@/components/admin/AdminDialog';
import { EmptyState, Panel, SkeletonLine, StatusPill } from '@/components/admin/AdminPrimitives';
import { useAdmin } from '@/components/admin/AdminProvider';
import { Icon } from '@/components/ui/Icon';
import { formatAuditAction, formatDateTime, formatEntityType, formatRole } from '@/lib/admin/format';
import type { AdminAuditEntry, AdminAuditFacets, OffsetMeta } from '@/lib/admin/types';

const PAGE_SIZE = 25;
const EMPTY_FILTERS = { q: '', actorId: '', action: '', entityType: '', entityId: '', from: '', to: '' };
type Filters = typeof EMPTY_FILTERS;

const control =
  'w-full rounded-sm border border-admin-line bg-white px-3 py-2 text-xs text-admin-obsidian focus:border-admin-obsidian focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-obsidian/20';

function actionTone(action: string): 'neutral' | 'positive' | 'pending' | 'wine' | 'negative' {
  if (action.includes('failed')) return 'negative';
  if (action.includes('removed') || action.includes('deleted') || action.includes('archived') || action.startsWith('order.')) return 'wine';
  if (action.includes('created') || action.includes('uploaded') || action.includes('succeeded')) return 'positive';
  if (action.startsWith('inventory.')) return 'pending';
  return 'neutral';
}

function renderValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  // Lists of records (e.g. restocked lines) read better as "key: value" groups than as raw JSON.
  if (Array.isArray(value) && value.every((v) => v && typeof v === 'object' && !Array.isArray(v))) {
    return value
      .map((v) =>
        Object.entries(v as Record<string, unknown>)
          .map(([k, inner]) => `${humanKey(k)}: ${typeof inner === 'object' && inner !== null ? JSON.stringify(inner) : String(inner)}`)
          .join(', ')
      )
      .join(' · ');
  }
  if (Array.isArray(value)) return value.map((v) => (typeof v === 'object' ? JSON.stringify(v) : String(v))).join(', ');
  return JSON.stringify(value);
}

function humanKey(key: string) {
  return key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
}

/** Renders before/after pairs as a change table, and any remaining metadata as a definition list. */
function AuditDetail({ entry }: { entry: AdminAuditEntry }) {
  const meta = entry.metadata ?? {};
  const before = (meta.before && typeof meta.before === 'object' ? meta.before : null) as Record<string, unknown> | null;
  const after = (meta.after && typeof meta.after === 'object' ? meta.after : null) as Record<string, unknown> | null;
  const changeKeys = Array.from(new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]));
  const rest = Object.entries(meta).filter(([k]) => k !== 'before' && k !== 'after');

  return (
    <div className="grid gap-4 bg-admin-linen/30 px-5 py-4 text-xs lg:grid-cols-2">
      <div>
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-admin-muted">Change</p>
        {changeKeys.length ? (
          <table className="mt-2 w-full border-collapse text-left">
            <caption className="sr-only">Before and after values</caption>
            <thead>
              <tr className="font-mono text-[10px] uppercase tracking-[0.12em] text-admin-subtle">
                <th scope="col" className="py-1 pr-3 font-medium">Field</th>
                <th scope="col" className="py-1 pr-3 font-medium">Before</th>
                <th scope="col" className="py-1 font-medium">After</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-admin-line/70">
              {changeKeys.map((key) => (
                <tr key={key}>
                  <td className="py-1.5 pr-3 text-admin-charcoal">{humanKey(key)}</td>
                  <td className="break-all py-1.5 pr-3 font-mono text-admin-wine">{renderValue(before?.[key])}</td>
                  <td className="break-all py-1.5 font-mono text-emerald-800">{renderValue(after?.[key])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="mt-2 text-admin-muted">No before/after values were recorded for this event.</p>
        )}
      </div>
      <div>
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-admin-muted">Context</p>
        <dl className="mt-2 space-y-1.5">
          <div className="flex gap-3">
            <dt className="w-28 shrink-0 text-admin-subtle">Entity</dt>
            <dd className="break-all font-mono text-admin-charcoal">
              {formatEntityType(entry.entityType)}
              {entry.entityId ? ` · ${entry.entityId}` : ''}
            </dd>
          </div>
          {entry.ipAddress ? (
            <div className="flex gap-3">
              <dt className="w-28 shrink-0 text-admin-subtle">IP address</dt>
              <dd className="font-mono text-admin-charcoal">{entry.ipAddress}</dd>
            </div>
          ) : null}
          {rest.map(([key, value]) => (
            <div key={key} className="flex gap-3">
              <dt className="w-28 shrink-0 text-admin-subtle">{humanKey(key)}</dt>
              <dd className="min-w-0 break-all font-mono text-admin-charcoal">{renderValue(value)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

export default function AdminAuditPage() {
  const { hasPermission, loading: authLoading } = useAdmin();
  const canRead = hasPermission('audit:read');

  const [facets, setFacets] = useState<AdminAuditFacets | null>(null);
  const [items, setItems] = useState<AdminAuditEntry[]>([]);
  const [meta, setMeta] = useState<OffsetMeta>({ total: 0, limit: PAGE_SIZE, offset: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const [draft, setDraft] = useState<Filters>(EMPTY_FILTERS);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [offset, setOffset] = useState(0);
  const [ready, setReady] = useState(false);

  // Deep links such as /admin/audit?entityType=order&entityId=<uuid>.
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const initial = { ...EMPTY_FILTERS };
    for (const key of Object.keys(EMPTY_FILTERS) as (keyof Filters)[]) initial[key] = sp.get(key) ?? '';
    setDraft(initial);
    setFilters(initial);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!canRead) return;
    fetch('/api/admin/audit-logs/facets', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { data?: AdminAuditFacets } | null) => setFacets(body?.data ?? null))
      .catch(() => undefined);
  }, [canRead]);

  const load = useCallback(async () => {
    if (!canRead || !ready) return;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
    for (const [k, v] of Object.entries(filters)) if (v) params.set(k, v);
    try {
      const res = await fetch(`/api/admin/audit-logs?${params.toString()}`, { credentials: 'same-origin', cache: 'no-store' });
      const body = (await res.json().catch(() => null)) as { data?: AdminAuditEntry[]; meta?: OffsetMeta } | null;
      if (!res.ok || !body?.data) {
        setError(apiErrorMessage(body, 'Unable to load the audit log.'));
        return;
      }
      setItems(body.data);
      if (body.meta) setMeta(body.meta);
      // Keep the URL shareable without adding history entries.
      const shareable = new URLSearchParams();
      for (const [k, v] of Object.entries(filters)) if (v) shareable.set(k, v);
      window.history.replaceState(null, '', shareable.toString() ? `/admin/audit?${shareable.toString()}` : '/admin/audit');
    } catch {
      setError('Could not reach the administration API.');
    } finally {
      setLoading(false);
    }
  }, [canRead, filters, offset, ready]);

  useEffect(() => {
    void load();
  }, [load]);

  const apply = (next: Filters) => {
    if (next.from && next.to && next.from > next.to) {
      setError('The start date must be on or before the end date.');
      return;
    }
    setOffset(0);
    setExpanded(null);
    setDraft(next);
    setFilters(next);
  };
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    apply({ ...draft, q: draft.q.trim(), entityId: draft.entityId.trim() });
  };
  const activeCount = useMemo(() => Object.values(filters).filter(Boolean).length, [filters]);
  const page = Math.floor(meta.offset / PAGE_SIZE) + 1;
  const totalPages = Math.max(1, Math.ceil(meta.total / PAGE_SIZE));

  if (authLoading) return <SkeletonLine className="h-64" />;

  if (!canRead) {
    return (
      <Panel>
        <EmptyState
          icon="lock"
          title="Audit log is restricted"
          description="Only Super Administrators can review the audit trail. Ask a Super Administrator if you need a record of a specific change."
          action={
            <Link href="/admin" className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white">
              Back to overview
            </Link>
          }
        />
      </Panel>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-admin-muted">Administration</p>
          <h2 className="mt-1 font-display text-3xl font-semibold text-admin-obsidian">Audit log</h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-admin-muted">
            An append-only record of every administrative action. Secrets and customer contact or payment details are never shown here.
          </p>
        </div>
      </div>

      <Panel>
        <form onSubmit={onSubmit} className="space-y-3 border-b border-admin-line px-5 py-4" aria-label="Filter audit log">
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <div className="relative sm:col-span-2">
              <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-admin-subtle" />
              <input
                type="search"
                value={draft.q}
                onChange={(e) => setDraft({ ...draft, q: e.target.value })}
                placeholder="Search actor, action, reference or details…"
                aria-label="Search audit log"
                className={`${control} pl-9`}
              />
            </div>
            <select aria-label="Filter by administrator" value={draft.actorId} onChange={(e) => apply({ ...draft, actorId: e.target.value })} className={control}>
              <option value="">All administrators</option>
              {facets?.actors.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({formatRole(a.role)})
                </option>
              ))}
            </select>
            <select aria-label="Filter by action" value={draft.action} onChange={(e) => apply({ ...draft, action: e.target.value })} className={control}>
              <option value="">All actions</option>
              {facets?.actions.map((a) => (
                <option key={a.value} value={a.value}>
                  {formatAuditAction(a.value)} ({a.count})
                </option>
              ))}
            </select>
            <select aria-label="Filter by entity type" value={draft.entityType} onChange={(e) => apply({ ...draft, entityType: e.target.value })} className={control}>
              <option value="">All entities</option>
              {facets?.entityTypes.map((t) => (
                <option key={t.value} value={t.value}>
                  {formatEntityType(t.value)} ({t.count})
                </option>
              ))}
            </select>
            <input
              value={draft.entityId}
              onChange={(e) => setDraft({ ...draft, entityId: e.target.value })}
              placeholder="Entity ID (exact)"
              aria-label="Entity ID"
              className={`${control} font-mono`}
            />
            <label className="flex items-center gap-2 text-[11px] text-admin-muted">
              <span className="w-8 shrink-0">From</span>
              <input type="date" value={draft.from} max={draft.to || undefined} onChange={(e) => apply({ ...draft, from: e.target.value })} className={control} />
            </label>
            <label className="flex items-center gap-2 text-[11px] text-admin-muted">
              <span className="w-8 shrink-0">To</span>
              <input type="date" value={draft.to} min={draft.from || undefined} onChange={(e) => apply({ ...draft, to: e.target.value })} className={control} />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white hover:bg-admin-charcoal">
              Apply filters
            </button>
            {activeCount ? (
              <button
                type="button"
                onClick={() => {
                  setDraft(EMPTY_FILTERS);
                  apply(EMPTY_FILTERS);
                }}
                className="rounded-sm border border-admin-line px-3 py-2 text-xs font-medium text-admin-charcoal hover:bg-admin-linen"
              >
                Clear {activeCount} filter{activeCount === 1 ? '' : 's'}
              </button>
            ) : null}
          </div>
        </form>

        {loading ? (
          <div className="space-y-3 p-5" aria-busy="true" aria-label="Loading audit log">
            {Array.from({ length: 6 }).map((_, i) => (
              <SkeletonLine key={i} className="h-10" />
            ))}
          </div>
        ) : error ? (
          <EmptyState icon="alert" title="Audit log unavailable" description={error} action={<button type="button" onClick={() => void load()} className="rounded-sm border border-admin-line px-4 py-2 text-xs font-medium">Try again</button>} />
        ) : items.length === 0 ? (
          <EmptyState
            icon="history"
            title={activeCount ? 'No events match these filters' : 'No audit events yet'}
            description={activeCount ? 'Try a wider date range or remove a filter.' : 'Administrative actions will appear here as they happen.'}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-xs">
              <caption className="sr-only">Audit events, newest first</caption>
              <thead>
                <tr className="border-b border-admin-line bg-admin-linen/45 font-mono text-[10px] uppercase tracking-[0.15em] text-admin-muted">
                  <th scope="col" className="px-5 py-3 font-medium">When</th>
                  <th scope="col" className="px-3 py-3 font-medium">Administrator</th>
                  <th scope="col" className="px-3 py-3 font-medium">Action</th>
                  <th scope="col" className="px-3 py-3 font-medium">Entity</th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">
                    <span className="sr-only">Details</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-admin-line">
                {items.map((entry) => {
                  const open = expanded === entry.id;
                  const ref = typeof entry.metadata?.reference === 'string' ? entry.metadata.reference : null;
                  const sku = typeof entry.metadata?.sku === 'string' ? entry.metadata.sku : null;
                  return (
                    <Fragment key={entry.id}>
                      <tr className={open ? 'bg-admin-linen/40' : 'hover:bg-admin-linen/25'}>
                        <td className="whitespace-nowrap px-5 py-3 font-mono text-[11px] text-admin-charcoal">{formatDateTime(entry.createdAt)}</td>
                        <td className="px-3 py-3">
                          <p className="font-medium text-admin-obsidian">{entry.actorName ?? entry.actorLabel}</p>
                          <p className="font-mono text-[10px] text-admin-muted">
                            {entry.actorName ? entry.actorLabel : 'Not a current account'}
                            {entry.actorRole ? ` · ${formatRole(entry.actorRole)}` : ''}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <StatusPill label={formatAuditAction(entry.action)} tone={actionTone(entry.action)} />
                        </td>
                        <td className="px-3 py-3 text-admin-charcoal">
                          {formatEntityType(entry.entityType)}
                          {ref ? (
                            <Link href={`/admin/store/orders/${ref}`} className="ml-1.5 font-mono text-[11px] text-admin-wine hover:underline">
                              {ref}
                            </Link>
                          ) : sku ? (
                            <span className="ml-1.5 font-mono text-[11px] text-admin-muted">{sku}</span>
                          ) : null}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            type="button"
                            aria-expanded={open}
                            aria-controls={`audit-detail-${entry.id}`}
                            onClick={() => setExpanded(open ? null : entry.id)}
                            className="inline-flex items-center gap-1 rounded-sm px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-admin-charcoal hover:bg-admin-linen focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-obsidian/30"
                          >
                            {open ? 'Hide' : 'Details'}
                            <Icon name={open ? 'chevron-up' : 'chevron-down'} className="h-3 w-3" />
                          </button>
                        </td>
                      </tr>
                      {open ? (
                        <tr id={`audit-detail-${entry.id}`}>
                          <td colSpan={5} className="p-0">
                            <AuditDetail entry={entry} />
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-admin-line px-5 py-3 text-xs text-admin-muted">
          <span className="font-mono text-[11px]" aria-live="polite">
            {meta.total} event{meta.total === 1 ? '' : 's'} · Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={meta.offset <= 0 || loading}
              onClick={() => {
                setExpanded(null);
                setOffset((o) => Math.max(0, o - PAGE_SIZE));
              }}
              className="rounded-sm border border-admin-line px-3 py-1 text-xs font-medium text-admin-obsidian hover:bg-admin-linen disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => {
                setExpanded(null);
                setOffset((o) => o + PAGE_SIZE);
              }}
              className="rounded-sm border border-admin-line px-3 py-1 text-xs font-medium text-admin-obsidian hover:bg-admin-linen disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </Panel>
    </div>
  );
}
