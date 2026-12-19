import Link from 'next/link';
import { EmptyState, Panel, StatusPill } from '@/components/admin/AdminPrimitives';
import { Icon } from '@/components/ui/Icon';

export default function AdminHotelsPage() {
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
            The public Hotels showcase presents illustrative property profiles only. Hotel inventory, room rates, availability calendars, and reservation workflows have not been built yet.
          </p>
        </div>
        <Link
          href="/hotels"
          className="inline-flex items-center gap-2 rounded-sm border border-admin-line bg-admin-linen/60 px-3.5 py-2 text-xs font-medium text-admin-obsidian hover:bg-admin-linen"
        >
          View public showcase
          <Icon name="external-link" className="h-3.5 w-3.5 text-admin-muted" />
        </Link>
      </div>

      <Panel kicker="Operations" title="Hotels management">
        <EmptyState
          icon="bed"
          title="Reservation workflows not started"
          description="No database tables, occupancy metrics, or booking actions exist for Hotels in this phase. This section is intentionally reserved so Hotels operations integrate directly into URJ Admin once approved."
        />
      </Panel>
    </div>
  );
}
