'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { CartProvider } from '@/components/store/cart/CartProvider';
import { PageSlot } from '@/components/layout/PageSlot';
import { CartDrawer } from '@/components/store/cart/CartDrawer';

/*
 * Keeps the public storefront chrome (header, footer, shopping cart) completely isolated
 * from the /admin workspace without moving existing public route files.
 */
export function RootShell({
  header,
  footer,
  children
}: {
  header: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const isAdmin = pathname === '/admin' || pathname.startsWith('/admin/');

  if (isAdmin) {
    return <>{children}</>;
  }

  return (
    <CartProvider>
      {header}
      <main id="main" className="flex-1">
        <PageSlot>{children}</PageSlot>
      </main>
      {footer}
      <CartDrawer />
    </CartProvider>
  );
}
