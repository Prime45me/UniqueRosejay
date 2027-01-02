import Link from 'next/link';
import type { ReactNode } from 'react';

/** The page around the password reset forms, for people who are not signed in. */
export function SignedOutCard({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-admin-linen px-6 py-12">
      <div className="w-full max-w-md">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-admin-wine">Administrator Access</p>
        <h1 className="mt-2 font-display text-[36px] font-semibold leading-tight text-admin-obsidian">{title}</h1>
        <p className="mt-2 text-sm text-admin-muted">{intro}</p>
        <div className="mt-8 rounded-sm border border-admin-line bg-white p-6 shadow-sm sm:p-8">{children}</div>
        <p className="mt-6 text-center text-xs text-admin-muted">
          <Link href="/admin/login" className="text-admin-charcoal underline underline-offset-2 hover:text-admin-obsidian">
            Back to sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
