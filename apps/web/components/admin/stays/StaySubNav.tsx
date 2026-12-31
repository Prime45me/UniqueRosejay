'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ADMIN_STAYS } from '@/lib/admin/stays';
import type { StayDivision } from '@/lib/stays/types';

export function StaySubNav({ division }: { division: StayDivision }) {
  const { name, path } = ADMIN_STAYS[division];
  const requests = `${path}/reservations`;
  const onRequests = usePathname().startsWith(requests);
  const tabs = [
    { label: name, href: path },
    { label: 'Reservation requests', href: requests }
  ];
  return (
    <nav className="flex flex-wrap items-center gap-1 border-b border-admin-line" aria-label={`${name} management sections`}>
      {tabs.map((tab) => {
        const active = (tab.href === requests) === onRequests;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={`relative px-4 py-2.5 text-xs font-medium transition-colors ${active ? 'text-admin-obsidian' : 'text-admin-muted hover:text-admin-obsidian'}`}
          >
            {tab.label}
            {active ? <span className="absolute inset-x-0 bottom-0 h-[2px] bg-admin-wine" aria-hidden /> : null}
          </Link>
        );
      })}
    </nav>
  );
}
