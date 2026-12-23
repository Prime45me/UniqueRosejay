import Link from 'next/link';
import { EmptyState, Panel, StatusPill } from '@/components/admin/AdminPrimitives';
import { Icon } from '@/components/ui/Icon';

export default function AdminApartmentsPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-sm border border-admin-line bg-white px-6 py-5">
        <div>
          <div className="flex items-center gap-2.5">
            <StatusPill label="Showcase only" tone="neutral" />
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-admin-muted">
              Not yet operational
            </span>
          </div>
          <p className="mt-2 max-w-2xl text-sm text-admin-muted">
            The public Apartments section displays illustrative residences only. Live tenancy management, lease terms, rental availability, and enquiry submission workflows are not yet implemented.
          </p>
        </div>
        <Link
          href="/apartments"
          className="inline-flex items-center gap-2 rounded-sm border border-admin-line bg-admin-linen/60 px-3.5 py-2 text-xs font-medium text-admin-obsidian hover:bg-admin-linen"
        >
          View public showcase
          <Icon name="external-link" className="h-3.5 w-3.5 text-admin-muted" />
        </Link>
      </div>

      <Panel kicker="Operations" title="Apartments management">
        <EmptyState
          icon="building"
          title="Rental workflows not started"
          description="No database tables, lease counts, or enquiry actions exist for Apartments in this phase. This workspace is reserved for future residence administration."
        />
      </Panel>
    </div>
  );
}
