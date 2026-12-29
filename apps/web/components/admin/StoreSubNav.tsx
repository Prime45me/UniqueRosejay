'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  { label: 'Products', href: '/admin/store' },
  { label: 'Categories', href: '/admin/store/categories' },
  { label: 'Inventory', href: '/admin/store/inventory' },
  { label: 'Orders', href: '/admin/store/orders' },
  { label: 'Reports', href: '/admin/store/reports' }
];

export function StoreSubNav() {
  const pathname = usePathname();
  return (
    <div className="flex flex-wrap items-center gap-1 border-b border-admin-line" role="tablist" aria-label="Store management sections">
      {TABS.map((tab) => {
        const active =
          tab.href === '/admin/store'
            ? pathname === '/admin/store' || pathname.startsWith('/admin/store/products')
            : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            role="tab"
            aria-selected={active}
            className={`relative px-4 py-2.5 text-xs font-medium transition-colors ${
              active ? 'text-admin-obsidian' : 'text-admin-muted hover:text-admin-obsidian'
            }`}
          >
            {tab.label}
            {active ? <span className="absolute inset-x-0 bottom-0 h-[2px] bg-admin-wine" aria-hidden /> : null}
          </Link>
        );
      })}
    </div>
  );
}
