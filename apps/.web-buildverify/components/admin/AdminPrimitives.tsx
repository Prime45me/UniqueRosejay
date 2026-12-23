import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/ui/Icon';
import { AdminDialog } from './AdminDialog';

export function StatusPill({
  label,
  tone = 'neutral'
}: {
  label: string;
  tone?: 'neutral' | 'positive' | 'pending' | 'wine' | 'negative';
}) {
  const styles = {
    neutral: 'border-admin-line bg-admin-linen text-admin-charcoal',
    positive: 'border-emerald-700/20 bg-emerald-50 text-emerald-800',
    pending: 'border-amber-700/20 bg-amber-50 text-amber-900',
    wine: 'border-admin-wine/25 bg-admin-wine/5 text-admin-wine',
    negative: 'border-red-700/20 bg-red-50 text-red-800'
  }[tone];

  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-sm border px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] ${styles}`}>
      {label}
    </span>
  );
}

export function Panel({
  title,
  kicker,
  action,
  children,
  className = ''
}: {
  title?: string;
  kicker?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`min-w-0 rounded-sm border border-admin-line bg-white ${className}`}>
      {title || kicker || action ? (
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-admin-line px-5 py-4">
          <div>
            {kicker ? (
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-admin-muted">{kicker}</p>
            ) : null}
            {title ? (
              <h2 className="mt-0.5 font-display text-[20px] font-semibold leading-snug text-admin-obsidian">
                {title}
              </h2>
            ) : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action
}: {
  icon: IconName;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-sm border border-admin-line bg-admin-linen text-admin-charcoal">
        <Icon name={icon} className="h-5 w-5" />
      </div>
      <h3 className="mt-4 font-display text-lg font-semibold text-admin-obsidian">{title}</h3>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-admin-muted">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
  children
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}) {
  return (
    <AdminDialog open={open} onClose={onCancel} labelledBy="confirm-dialog-title" describedBy="confirm-dialog-description" busy={busy}>
      {destructive ? (
        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-admin-wine">Please confirm</p>
      ) : null}
      <h3 id="confirm-dialog-title" className="mt-1 font-display text-2xl font-semibold text-admin-obsidian">
        {title}
      </h3>
      <p id="confirm-dialog-description" className="mt-2 text-sm leading-relaxed text-admin-muted">
        {description}
      </p>
      {children ? <div className="mt-4">{children}</div> : null}
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          data-autofocus={destructive ? true : undefined}
          className="rounded-sm border border-admin-line bg-white px-4 py-2 text-xs font-medium text-admin-charcoal transition-colors hover:bg-admin-linen focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-obsidian/40 disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onConfirm}
          className={`rounded-sm px-4 py-2 text-xs font-medium text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-obsidian/40 disabled:opacity-60 ${
            destructive ? 'bg-admin-wine hover:bg-admin-wine-deep' : 'bg-admin-obsidian hover:bg-admin-charcoal'
          }`}
        >
          {busy ? 'Applying…' : confirmLabel}
        </button>
      </div>
    </AdminDialog>
  );
}

export function SkeletonLine({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-sm bg-admin-linen ${className}`} aria-hidden />;
}
