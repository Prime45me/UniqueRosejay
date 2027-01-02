'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PasswordForm } from '@/components/admin/PasswordForm';
import { SignedOutCard } from '@/components/admin/SignedOutCard';

export default function ResetPasswordPage() {
  /** null until the address has been read. */
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    const read = () => {
      const value = window.location.hash.slice(1);
      // Taken out of the address bar and the browser history once read.
      if (value) window.history.replaceState(null, '', window.location.pathname);
      // An effect can run twice; the second time the address is already clean.
      setToken((previous) => value || previous || '');
    };
    read();
    // Opening another link while this page is open only changes the part after "#".
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  return (
    <SignedOutCard title="Choose a new password" intro="You will be signed out on every device and can then sign in with the new password.">
      {token === null ? null : token ? (
        <>
          <PasswordForm
            key={token}
            endpoint="/api/admin/auth/reset-password"
            resetToken={token}
            idPrefix="reset-password"
            newPasswordLabel="New password"
            submitLabel="Save new password"
            // A full page load drops any signed-in state held in memory.
            onSuccess={() => window.location.assign('/admin/login?notice=password-changed')}
          />
          <p className="mt-5 text-xs text-admin-muted">
            Link expired?{' '}
            <Link href="/admin/forgot-password" className="underline underline-offset-2 hover:text-admin-obsidian">
              Ask for a new one
            </Link>
          </p>
        </>
      ) : (
        <p role="alert" className="text-sm leading-relaxed text-admin-charcoal">
          This page needs the link from your email. Open the link again, or{' '}
          <Link href="/admin/forgot-password" className="text-admin-wine underline underline-offset-2">
            ask for a new one
          </Link>
          .
        </p>
      )}
    </SignedOutCard>
  );
}
