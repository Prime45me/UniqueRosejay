'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAdmin } from '@/components/admin/AdminProvider';
import { PageSlot } from '@/components/layout/PageSlot';
import { Icon, type IconName } from '@/components/ui/Icon';
import { formatRole, initialsFor } from '@/lib/admin/format';

interface NavItem {
  label: string;
  href: string;
  icon: IconName;
  group: 'workspace' | 'administration';
  badge?: string;
  permission?: string;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Overview', href: '/admin', icon: 'dashboard', group: 'workspace' },
  { label: 'Products', href: '/admin/store', icon: 'bag', group: 'workspace' },
  { label: 'Inventory', href: '/admin/store/inventory', icon: 'dashboard', group: 'workspace' },
  { label: 'Orders', href: '/admin/store/orders', icon: 'clock', group: 'workspace' },
  { label: 'Reports', href: '/admin/store/reports', icon: 'history', group: 'workspace' },
  { label: 'Enquiries', href: '/admin/enquiries', icon: 'mail', group: 'workspace', permission: 'orders:read' },
  { label: 'Hotels', href: '/admin/hotels', icon: 'bed', group: 'workspace' },
  { label: 'Apartments', href: '/admin/apartments', icon: 'building', group: 'workspace' },
  { label: 'Users & access', href: '/admin/users', icon: 'users', group: 'administration', permission: 'admins:read' },
  { label: 'Audit log', href: '/admin/audit', icon: 'history', group: 'administration', permission: 'audit:read' },
  { label: 'Settings', href: '/admin/settings', icon: 'settings', group: 'administration' }
];

function pageMeta(pathname: string): { section: string; title: string } {
  if (pathname === '/admin') return { section: 'Workspace', title: 'Overview' };
  if (pathname.startsWith('/admin/store/inventory')) return { section: 'Store', title: 'Inventory' };
  if (pathname.startsWith('/admin/store/orders/')) return { section: 'Store · Orders', title: 'Order detail' };
  if (pathname.startsWith('/admin/store/orders')) return { section: 'Store', title: 'Orders' };
  if (pathname.startsWith('/admin/store/reports')) return { section: 'Store', title: 'Reports' };
  if (pathname.startsWith('/admin/store/products/')) return { section: 'Store · Products', title: 'Product detail' };
  if (pathname.startsWith('/admin/store')) return { section: 'Store', title: 'Products' };
  if (pathname.startsWith('/admin/enquiries/')) return { section: 'Workspace', title: 'Enquiry detail' };
  if (pathname.startsWith('/admin/enquiries')) return { section: 'Workspace', title: 'Enquiries' };
  if (pathname.startsWith('/admin/hotels/reservations/')) return { section: 'Hotels · Requests', title: 'Reservation request' };
  if (pathname.startsWith('/admin/hotels/reservations')) return { section: 'Hotels', title: 'Reservation requests' };
  if (pathname.startsWith('/admin/hotels/')) return { section: 'Hotels', title: 'Hotel detail' };
  if (pathname.startsWith('/admin/hotels')) return { section: 'Workspace', title: 'Hotels' };
  if (pathname.startsWith('/admin/apartments/reservations/')) return { section: 'Apartments · Requests', title: 'Reservation request' };
  if (pathname.startsWith('/admin/apartments/reservations')) return { section: 'Apartments', title: 'Reservation requests' };
  if (pathname.startsWith('/admin/apartments/')) return { section: 'Apartments', title: 'Apartment detail' };
  if (pathname.startsWith('/admin/apartments')) return { section: 'Workspace', title: 'Apartments' };
  if (pathname.startsWith('/admin/users')) return { section: 'Administration', title: 'Users & access' };
  if (pathname.startsWith('/admin/settings')) return { section: 'Administration', title: 'Settings' };
  if (pathname.startsWith('/admin/audit')) return { section: 'Administration', title: 'Audit log' };
  return { section: 'Workspace', title: 'Administration' };
}

const SIDEBAR_KEY = 'urj_admin_sidebar_collapsed';

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { admin, loading, hasPermission, logout } = useAdmin();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  /** Null until loaded, or when the counts cannot be loaded. */
  const [waiting, setWaiting] = useState<{ newReservationRequests: number; newApartmentRequests: number; newEnquiries: number } | null>(null);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');
  const [signingOut, setSigningOut] = useState(false);

  const menuRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(SIDEBAR_KEY) === '1') setCollapsed(true);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    setMobileOpen(false);
    setMenuOpen(false);
    setNotifOpen(false);
    setCommandOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((open) => !open);
      } else if (e.key === 'Escape') {
        setCommandOpen(false);
        setMenuOpen(false);
        setNotifOpen(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  // Counts are refreshed on every page change and each time the panel opens. Nothing is pushed.
  const adminId = admin?.id;
  useEffect(() => {
    if (!adminId) return;
    let current = true;
    fetch('/api/admin/notifications', { credentials: 'same-origin', cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null)
      .then((body) => {
        if (current) setWaiting(body?.data ?? null);
      });
    return () => {
      current = false;
    };
  }, [adminId, pathname, notifOpen]);

  const commandResults = useMemo(() => {
    const q = commandQuery.trim().toLowerCase();
    const targets = [
      ...NAV_ITEMS.map((item) => ({ label: item.label, sub: item.group === 'workspace' ? 'Workspace' : 'Administration', href: item.href, icon: item.icon })),
      { label: 'View public Store', sub: 'External site', href: '/store', icon: 'external-link' as IconName },
      { label: 'View public Hotels', sub: 'External site', href: '/hotels', icon: 'external-link' as IconName },
      { label: 'View public Apartments', sub: 'External site', href: '/apartments', icon: 'external-link' as IconName }
    ];
    if (!q) return targets;
    return targets.filter((t) => t.label.toLowerCase().includes(q) || t.sub.toLowerCase().includes(q));
  }, [commandQuery]);

  // Keep /admin/login outside the authenticated shell.
  if (pathname === '/admin/login') {
    return <>{children}</>;
  }

  // Prevent rendering protected content before session check finishes or when redirecting.
  if (loading || !admin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-admin-linen px-6 text-admin-charcoal">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-admin-line border-t-admin-obsidian" aria-hidden />
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-admin-muted">Verifying administrator session</p>
        </div>
      </div>
    );
  }

  const meta = pageMeta(pathname);
  const waitingItems = [
    { count: waiting?.newReservationRequests ?? 0, label: 'New hotel requests', href: '/admin/hotels/reservations' },
    { count: waiting?.newApartmentRequests ?? 0, label: 'New apartment requests', href: '/admin/apartments/reservations' },
    { count: waiting?.newEnquiries ?? 0, label: 'New enquiries', href: '/admin/enquiries' }
  ].filter((item) => item.count > 0);
  const waitingTotal = waitingItems.reduce((sum, item) => sum + item.count, 0);
  const workspaceItems = NAV_ITEMS.filter((i) => i.group === 'workspace');
  const adminItems = NAV_ITEMS.filter((i) => i.group === 'administration');

  const isActive = (href: string) => {
    if (href === '/admin') return pathname === '/admin';
    if (href === '/admin/store') {
      return pathname === '/admin/store' || pathname.startsWith('/admin/store/products');
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const handleLogout = async () => {
    setSigningOut(true);
    await logout();
  };

  const renderNavSection = (label: string, items: NavItem[], isCompact: boolean) => (
    <div>
      {!isCompact ? (
        <p className="mb-2 px-3 font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-admin-beige/45">
          {label}
        </p>
      ) : (
        <div className="mx-3 mb-2 h-px bg-admin-obsidian-line" />
      )}
      <ul className="space-y-1">
        {items.map((item) => {
          const active = isActive(item.href);
          const locked = Boolean(item.permission && !hasPermission(item.permission));
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                title={isCompact ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={`group relative flex items-center gap-3 rounded-sm px-3 py-2 text-[13px] font-medium transition-colors ${
                  active
                    ? 'bg-admin-obsidian-soft text-white'
                    : 'text-admin-beige/70 hover:bg-admin-obsidian-soft/70 hover:text-white'
                } ${isCompact ? 'justify-center px-2' : ''}`}
              >
                {active ? (
                  <span
                    className="absolute inset-y-1.5 left-0 w-[2px] rounded-full bg-admin-wine"
                    aria-hidden
                  />
                ) : null}
                <Icon
                  name={item.icon}
                  className={`h-[17px] w-[17px] shrink-0 transition-colors ${
                    active ? 'text-admin-beige' : 'text-admin-beige/55 group-hover:text-admin-beige'
                  }`}
                />
                {!isCompact ? (
                  <>
                    <span className="truncate">{item.label}</span>
                    {locked ? (
                      <Icon name="lock" className="ml-auto h-3.5 w-3.5 text-admin-beige/40" title="Restricted role" />
                    ) : item.badge ? (
                      <span className="ml-auto rounded-sm border border-admin-obsidian-line bg-admin-obsidian px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-admin-beige/60">
                        {item.badge}
                      </span>
                    ) : null}
                  </>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );

  const sidebarContent = (isCompact: boolean) => (
    <div className="flex h-full flex-col bg-admin-obsidian text-admin-beige">
      {/* Brand header */}
      <div className={`flex h-16 shrink-0 items-center border-b border-admin-obsidian-line ${isCompact ? 'justify-center px-2' : 'justify-between px-4'}`}>
        <Link href="/admin" className="flex min-w-0 items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-admin-beige/25 bg-admin-wine-deep font-display text-sm font-semibold tracking-wider text-admin-beige">
            U
          </span>
          {!isCompact ? (
            <span className="min-w-0 leading-tight">
              <span className="block truncate font-display text-[17px] font-semibold tracking-[0.01em] text-white">
                Unique RoseJay
              </span>
              <span className="block font-mono text-[9px] uppercase tracking-[0.22em] text-admin-beige/55">
                Enterprise Admin
              </span>
            </span>
          ) : null}
        </Link>
        {!isCompact ? (
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label="Collapse sidebar"
            className="hidden h-7 w-7 items-center justify-center rounded-sm text-admin-beige/50 transition-colors hover:bg-admin-obsidian-soft hover:text-white lg:flex"
          >
            <Icon name="chevron-left" className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {/* Navigation */}
      <nav aria-label="Administration" className="flex-1 space-y-7 overflow-y-auto px-3 py-5">
        {renderNavSection('Workspace', workspaceItems, isCompact)}
        {renderNavSection('Administration', adminItems, isCompact)}
      </nav>

      {/* Bottom utilities */}
      <div className="border-t border-admin-obsidian-line p-3">
        {isCompact ? (
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label="Expand sidebar"
            className="mb-2 flex h-9 w-full items-center justify-center rounded-sm text-admin-beige/60 transition-colors hover:bg-admin-obsidian-soft hover:text-white"
          >
            <Icon name="chevron-right" className="h-4 w-4" />
          </button>
        ) : null}
        <Link
          href="/"
          title={isCompact ? 'View public website' : undefined}
          className={`flex items-center gap-3 rounded-sm px-3 py-2 text-[12px] text-admin-beige/65 transition-colors hover:bg-admin-obsidian-soft hover:text-white ${
            isCompact ? 'justify-center px-2' : ''
          }`}
        >
          <Icon name="external-link" className="h-4 w-4 shrink-0" />
          {!isCompact ? <span>Public storefront</span> : null}
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-admin-linen text-admin-obsidian">
      {/* Desktop sidebar */}
      <aside
        style={{ width: collapsed ? 68 : 252 }}
        className="hidden shrink-0 border-r border-admin-obsidian-line transition-[width] duration-200 lg:sticky lg:top-0 lg:block lg:h-screen"
      >
        {sidebarContent(collapsed)}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Administration menu">
          <div className="fixed inset-0 bg-admin-obsidian/60 backdrop-blur-[1px]" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 flex w-[268px] max-w-[85vw] flex-col shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-3 top-4 z-20 flex h-8 w-8 items-center justify-center rounded-sm text-admin-beige/70 hover:bg-admin-obsidian-soft hover:text-white"
            >
              <Icon name="close" className="h-4 w-4" />
            </button>
            {sidebarContent(false)}
          </div>
        </div>
      ) : null}

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-x-clip">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-admin-line bg-admin-white/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="flex h-9 w-9 items-center justify-center rounded-sm border border-admin-line text-admin-charcoal transition-colors hover:bg-admin-linen lg:hidden"
            >
              <Icon name="menu" className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-admin-muted">
                <span className="hidden sm:inline">{meta.section}</span>
                <span className="hidden sm:inline" aria-hidden>/</span>
                <span className="truncate text-admin-charcoal">{meta.title}</span>
              </div>
              <h1 className="truncate font-display text-[22px] font-semibold leading-tight text-admin-obsidian">
                {meta.title}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {/* Command jump trigger */}
            <button
              type="button"
              onClick={() => {
                setCommandQuery('');
                setCommandOpen(true);
              }}
              aria-label="Quick navigation"
              className="flex h-9 items-center gap-2 rounded-sm border border-admin-line bg-admin-linen/60 px-2.5 text-xs text-admin-muted transition-colors hover:border-admin-charcoal/30 hover:text-admin-obsidian sm:px-3"
            >
              <Icon name="search" className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Jump to…</span>
              <kbd className="hidden rounded-sm border border-admin-line bg-white px-1.5 py-0.5 font-mono text-[10px] text-admin-subtle md:inline">
                Ctrl K
              </kbd>
            </button>

            {/* Work waiting for an answer. In-app only: no email or SMS is sent. */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label={waitingTotal ? `Notifications, ${waitingTotal} waiting` : 'Notifications'}
                aria-expanded={notifOpen}
                className="relative flex h-9 w-9 items-center justify-center rounded-sm border border-admin-line text-admin-charcoal transition-colors hover:bg-admin-linen"
              >
                <Icon name="bell" className="h-4 w-4" />
                {waitingTotal ? (
                  <span className="absolute -right-1.5 -top-1.5 min-w-[18px] rounded-full bg-admin-wine px-1 text-center font-mono text-[10px] leading-[18px] text-white" aria-hidden>
                    {waitingTotal > 99 ? '99+' : waitingTotal}
                  </span>
                ) : null}
              </button>
              {notifOpen ? (
                <div className="absolute right-0 mt-2 w-72 rounded-sm border border-admin-line bg-white p-4 shadow-lg">
                  <p className="text-xs font-semibold text-admin-obsidian">Waiting for an answer</p>
                  {waitingItems.length ? (
                    <ul className="mt-2 divide-y divide-admin-line border-y border-admin-line">
                      {waitingItems.map((item) => (
                        <li key={item.href}>
                          <Link href={item.href} className="flex items-center justify-between py-2.5 text-xs text-admin-charcoal hover:text-admin-wine">
                            {item.label}
                            <span className="font-mono font-medium text-admin-obsidian">{item.count}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-xs text-admin-muted">{waiting ? 'No new reservation requests or enquiries.' : 'Could not load the latest counts.'}</p>
                  )}
                  <p className="mt-2 text-[11px] leading-relaxed text-admin-subtle">Email and SMS alerts are not set up, so check here.</p>
                </div>
              ) : null}
            </div>

            {/* Profile / logout menu */}
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-expanded={menuOpen}
                aria-label="Administrator account menu"
                className="flex h-9 items-center gap-2.5 rounded-sm border border-admin-line bg-white pl-1.5 pr-2.5 transition-colors hover:border-admin-charcoal/30"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-sm bg-admin-obsidian font-mono text-[10px] font-medium text-admin-beige">
                  {initialsFor(admin.fullName)}
                </span>
                <span className="hidden text-left leading-tight sm:block">
                  <span className="block max-w-[132px] truncate text-xs font-medium text-admin-obsidian">
                    {admin.fullName}
                  </span>
                </span>
                <Icon name="chevron-down" className="h-3.5 w-3.5 text-admin-muted" />
              </button>

              {menuOpen ? (
                <div className="absolute right-0 mt-2 w-64 rounded-sm border border-admin-line bg-white shadow-lg">
                  <div className="border-b border-admin-line px-4 py-3">
                    <p className="truncate text-sm font-semibold text-admin-obsidian">{admin.fullName}</p>
                    <p className="truncate font-mono text-[11px] text-admin-muted">{admin.email}</p>
                    <span className="mt-2 inline-flex items-center rounded-sm border border-admin-wine/25 bg-admin-wine/5 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-admin-wine">
                      {formatRole(admin.role)}
                    </span>
                  </div>
                  <div className="p-1.5">
                    <Link
                      href="/admin/settings"
                      className="flex items-center gap-2.5 rounded-sm px-3 py-2 text-xs text-admin-charcoal transition-colors hover:bg-admin-linen"
                    >
                      <Icon name="settings" className="h-3.5 w-3.5 text-admin-muted" />
                      Settings
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      disabled={signingOut}
                      className="flex w-full items-center gap-2.5 rounded-sm px-3 py-2 text-left text-xs text-admin-wine transition-colors hover:bg-admin-wine/5 disabled:opacity-60"
                    >
                      <Icon name="logout" className="h-3.5 w-3.5" />
                      {signingOut ? 'Signing out…' : 'Sign out'}
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        {/* Page body */}
        <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <PageSlot>{children}</PageSlot>
        </main>
      </div>

      {/* Quick navigation command palette */}
      {commandOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-admin-obsidian/50 px-4 pt-[12vh] backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="Quick navigation"
          onClick={() => setCommandOpen(false)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-sm border border-admin-line bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-admin-line px-4 py-3">
              <Icon name="search" className="h-4 w-4 text-admin-muted" />
              <input
                type="text"
                autoFocus
                value={commandQuery}
                onChange={(e) => setCommandQuery(e.target.value)}
                placeholder="Jump to a section or storefront page…"
                className="w-full bg-transparent text-sm text-admin-obsidian placeholder:text-admin-subtle focus:outline-none"
              />
              <kbd className="rounded-sm border border-admin-line px-1.5 py-0.5 font-mono text-[10px] text-admin-subtle">
                ESC
              </kbd>
            </div>
            <ul className="max-h-72 overflow-y-auto p-2">
              {commandResults.length === 0 ? (
                <li className="px-3 py-6 text-center text-xs text-admin-muted">No matching sections.</li>
              ) : (
                commandResults.map((item) => (
                  <li key={item.href}>
                    <button
                      type="button"
                      onClick={() => {
                        setCommandOpen(false);
                        router.push(item.href);
                      }}
                      className="flex w-full items-center justify-between rounded-sm px-3 py-2.5 text-left text-sm text-admin-obsidian transition-colors hover:bg-admin-linen"
                    >
                      <span className="flex items-center gap-3">
                        <Icon name={item.icon} className="h-4 w-4 text-admin-muted" />
                        <span>{item.label}</span>
                      </span>
                      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-admin-subtle">
                        {item.sub}
                      </span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>
      ) : null}
    </div>
  );
}
