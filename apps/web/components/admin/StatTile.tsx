import Link from 'next/link';

/** One figure that opens the matching list. `attention` marks work that is waiting, only when there is some. */
export function StatTile({
  label,
  value,
  hint,
  href,
  attention = false
}: {
  label: string;
  value: number;
  hint: string;
  href: string;
  attention?: boolean;
}) {
  const highlight = attention && value > 0;
  return (
    <Link
      href={href}
      className={`block rounded-sm border bg-white p-4 transition-colors hover:bg-admin-linen/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-obsidian/40 ${
        highlight ? 'border-admin-wine/40' : 'border-admin-line'
      }`}
    >
      <span className="block font-mono text-[10px] uppercase tracking-[0.14em] text-admin-muted">{label}</span>
      <span
        className={`mt-2.5 block font-mono text-[28px] font-medium leading-none tabular-nums ${
          highlight ? 'text-admin-wine' : 'text-admin-obsidian'
        }`}
      >
        {value}
      </span>
      <span className="mt-2 block text-[11px] leading-snug text-admin-muted">{hint}</span>
    </Link>
  );
}
