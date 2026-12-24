import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/Icon';

/** Bordered explanatory panel. */
export function NoticePanel({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={`flex items-start gap-3 rounded-sm border border-hairline bg-surface-elevated p-4 sm:p-5 ${className}`}>
      <Icon name="info" className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
      <div className="text-sm leading-relaxed text-ink-muted">
        <p className="font-semibold text-ink">{title}</p>
        <div className="mt-1">{children}</div>
      </div>
    </div>
  );
}

/** Two-column label/value ledger with hairline rules (spec sheets, terms, room tiers). */
export function Ledger({ rows, className = '' }: { rows: { label: ReactNode; value: ReactNode }[]; className?: string }) {
  return (
    <dl className={`divide-y divide-hairline rounded-sm border border-hairline bg-canvas text-xs ${className}`}>
      {rows.map((row, index) => (
        <div key={index} className="flex items-baseline justify-between gap-4 px-3.5 py-2.5">
          <dt className="text-ink-muted">{row.label}</dt>
          <dd className="text-right font-mono font-medium text-ink">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}
