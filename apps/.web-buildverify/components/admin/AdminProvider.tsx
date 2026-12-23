'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { AdminUser } from '@/lib/admin/types';

interface AdminContextValue {
  admin: AdminUser | null;
  loading: boolean;
  hasPermission: (permission: string) => boolean;
  refresh: () => Promise<AdminUser | null>;
  logout: () => Promise<void>;
  setAdmin: (user: AdminUser | null) => void;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isLoginRoute = pathname === '/admin/login';

  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async (): Promise<AdminUser | null> => {
    try {
      const res = await fetch('/api/admin/auth/me', {
        credentials: 'same-origin',
        cache: 'no-store'
      });
      if (!res.ok) {
        setAdmin(null);
        return null;
      }
      const body = (await res.json()) as { data?: { admin?: AdminUser } };
      const user = body.data?.admin ?? null;
      setAdmin(user);
      return user;
    } catch {
      setAdmin(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (loading) return;
    if (!admin && !isLoginRoute) {
      router.replace('/admin/login');
    } else if (admin && isLoginRoute) {
      router.replace('/admin');
    }
  }, [admin, isLoginRoute, loading, router]);

  const logout = useCallback(async () => {
    try {
      await fetch('/api/admin/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store'
      });
    } finally {
      setAdmin(null);
      router.replace('/admin/login');
    }
  }, [router]);

  const hasPermission = useCallback(
    (permission: string) => Boolean(admin?.permissions?.includes(permission)),
    [admin]
  );

  return (
    <AdminContext.Provider value={{ admin, loading, hasPermission, refresh, logout, setAdmin }}>
      {children}
    </AdminContext.Provider>
  );
}

export function useAdmin() {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error('useAdmin must be used inside AdminProvider');
  return ctx;
}
