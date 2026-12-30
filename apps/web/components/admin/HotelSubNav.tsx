'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  { label: 'Hotels', href: '/admin/hotels' },
  { label: 'Reservation requests', href: '/admin/hotels/reservations' }
];

export function HotelSubNav() {
  const onRequests = usePathname().startsWith('/admin/hotels/reservations');
  return (
    <nav className="flex flex-wrap items-center gap-1 border-b border-admin-line" aria-label="Hotels management sections">
      {TABS.map((tab) => {
        const active = (tab.href === '/admin/hotels/reservations') === onRequests;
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
