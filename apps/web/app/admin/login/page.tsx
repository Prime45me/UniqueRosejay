'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { useAdmin } from '@/components/admin/AdminProvider';
import { Icon } from '@/components/ui/Icon';
import type { AdminUser } from '@/lib/admin/types';

/** How many hotels or apartments the public can see, or null when that is unknown. */
async function countPublished(division: 'hotels' | 'apartments') {
  try {
    const res = await fetch(`/api/${division}`);
    const body = (await res.json()) as { data?: unknown };
    return res.ok && Array.isArray(body.data) ? body.data.length : null;
  } catch {
    return null;
  }
}

const divisionLine = (count: number | null, noun: string) =>
  count ? `${count} ${noun}${count === 1 ? '' : 's'} live` : 'Showcase only';

export default function AdminLoginPage() {
  const router = useRouter();
  const { setAdmin } = useAdmin();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  const [passwordChanged, setPasswordChanged] = useState(false);
  useEffect(() => {
    setPasswordChanged(new URLSearchParams(window.location.search).get('notice') === 'password-changed');
  }, []);

  const [hotels, setHotels] = useState<number | null>(null);
  const [apartments, setApartments] = useState<number | null>(null);
  useEffect(() => {
    void countPublished('hotels').then(setHotels);
    void countPublished('apartments').then(setApartments);
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const nextFieldErrors: { email?: string; password?: string } = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextFieldErrors.email = 'Enter a valid administrator email address.';
    }
    if (!password) {
      nextFieldErrors.password = 'Enter your password.';
    }
    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ email: trimmedEmail, password })
      });
      const body = (await res.json().catch(() => null)) as {
        data?: { admin?: AdminUser };
        error?: { message?: string };
      } | null;

      if (!res.ok || !body?.data?.admin) {
        setError(body?.error?.message ?? 'Unable to sign in. Check your credentials and try again.');
        return;
      }

      setAdmin(body.data.admin);
      router.replace('/admin');
    } catch {
      setError('The administration service could not be reached. Verify the API server is running.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-admin-linen lg:grid-cols-[1.08fr_1fr]">
      {/* Architectural Obsidian Brand Panel */}
      <aside className="relative flex flex-col justify-between bg-admin-obsidian px-8 py-10 text-admin-beige lg:px-14 lg:py-14">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3.5 transition-opacity hover:opacity-85">
            <span className="flex h-9 w-9 items-center justify-center rounded-sm border border-admin-beige/25 bg-admin-wine-deep font-display text-base font-semibold text-admin-beige">
              U
            </span>
            <span className="leading-tight">
              <span className="block font-display text-xl font-semibold tracking-[0.01em] text-white">
                Unique RoseJay
              </span>
              <span className="block font-mono text-[9px] uppercase tracking-[0.26em] text-admin-beige/60">
                Enterprises
              </span>
            </span>
          </Link>
          <span className="rounded-sm border border-admin-obsidian-line px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.16em] text-admin-beige/55">
            Internal Console
          </span>
        </div>

        <div className="my-12 max-w-lg lg:my-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.24em] text-admin-beige/55">
            Centralised Operations
          </p>
          <h1 className="mt-4 font-display text-[42px] font-medium leading-[1.08] tracking-[-0.01em] text-white sm:text-[50px]">
            One quiet ledger for commerce, hotels &amp; residences.
          </h1>
          <p className="mt-5 text-sm leading-relaxed text-admin-beige/70">
            Authorised Unique RoseJay Enterprises personnel can monitor live Store activity, review incoming order requests, and oversee division readiness under a single audited workspace.
          </p>

          <dl className="mt-10 grid grid-cols-3 gap-5 border-t border-admin-obsidian-line pt-7">
            <div>
              <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-admin-beige/45">Store</dt>
              <dd className="mt-1 text-xs font-medium text-admin-beige">Catalogue and orders</dd>
            </div>
            <div>
              <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-admin-beige/45">Hotels</dt>
              <dd className="mt-1 text-xs font-medium text-admin-beige/70">{divisionLine(hotels, 'hotel')}</dd>
            </div>
            <div>
              <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-admin-beige/45">Apartments</dt>
              <dd className="mt-1 text-xs font-medium text-admin-beige/70">{divisionLine(apartments, 'apartment')}</dd>
            </div>
          </dl>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-admin-obsidian-line pt-6 text-[11px] text-admin-beige/50">
          <span className="flex items-center gap-2">
            <Icon name="shield" className="h-3.5 w-3.5 text-admin-beige/60" />
            Protected by HTTP-only revocable sessions
          </span>
          <Link href="/" className="font-mono uppercase tracking-[0.14em] text-admin-beige/65 hover:text-white">
            Return to site →
          </Link>
        </div>
      </aside>

      {/* Sign-in Form Panel */}
      <div className="flex items-center justify-center px-6 py-12 sm:px-10 lg:px-14">
        <div className="w-full max-w-md">
          <div className="mb-8">
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-admin-wine">
              Administrator Access
            </p>
            <h2 className="mt-2 font-display text-[36px] font-semibold leading-tight text-admin-obsidian">
              Sign in to URJ Admin
            </h2>
            <p className="mt-2 text-sm text-admin-muted">
              Use your provisioned administrator credentials. Public account registration is disabled.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="rounded-sm border border-admin-line bg-white p-6 shadow-sm sm:p-8">
            {passwordChanged && !error ? (
              <div role="status" className="mb-5 rounded-sm border border-emerald-700/20 bg-emerald-50 px-3.5 py-3 text-xs leading-relaxed text-emerald-900">
                Your password was changed. Sign in with the new password.
              </div>
            ) : null}
            {error ? (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-sm border border-admin-wine/30 bg-admin-wine/5 px-3.5 py-3 text-xs leading-relaxed text-admin-wine"
              >
                <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            <div className="space-y-5">
              <div>
                <label htmlFor="admin-email" className="block text-xs font-medium text-admin-charcoal">
                  Email address
                </label>
                <input
                  id="admin-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                  }}
                  placeholder="name@example.com"
                  aria-invalid={Boolean(fieldErrors.email)}
                  className={`mt-1.5 block w-full rounded-sm border bg-white px-3.5 py-2.5 text-sm text-admin-obsidian placeholder:text-admin-subtle/70 focus:outline-none focus:ring-2 ${
                    fieldErrors.email
                      ? 'border-admin-wine focus:border-admin-wine focus:ring-admin-wine/20'
                      : 'border-admin-line focus:border-admin-obsidian focus:ring-admin-obsidian/10'
                  }`}
                />
                {fieldErrors.email ? (
                  <p className="mt-1.5 text-xs text-admin-wine">{fieldErrors.email}</p>
                ) : null}
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="admin-password" className="block text-xs font-medium text-admin-charcoal">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="font-mono text-[10px] uppercase tracking-[0.14em] text-admin-muted hover:text-admin-obsidian"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
                <input
                  id="admin-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                  }}
                  placeholder="••••••••••••"
                  aria-invalid={Boolean(fieldErrors.password)}
                  className={`mt-1.5 block w-full rounded-sm border bg-white px-3.5 py-2.5 text-sm text-admin-obsidian placeholder:text-admin-subtle/70 focus:outline-none focus:ring-2 ${
                    fieldErrors.password
                      ? 'border-admin-wine focus:border-admin-wine focus:ring-admin-wine/20'
                      : 'border-admin-line focus:border-admin-obsidian focus:ring-admin-obsidian/10'
                  }`}
                />
                {fieldErrors.password ? (
                  <p className="mt-1.5 text-xs text-admin-wine">{fieldErrors.password}</p>
                ) : null}
                <Link href="/admin/forgot-password" className="mt-2.5 inline-block text-xs text-admin-wine underline underline-offset-2 hover:text-admin-obsidian">
                  Forgot your password?
                </Link>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-sm bg-admin-obsidian px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-admin-charcoal disabled:cursor-not-allowed disabled:opacity-65"
              >
                {submitting ? 'Signing in…' : 'Sign in'}
                {!submitting ? <Icon name="arrow-right" className="h-4 w-4" /> : null}
              </button>
            </div>
          </form>

          <p className="mt-6 text-center text-xs leading-relaxed text-admin-muted">
            Access attempts are recorded in the enterprise audit trail.
            <br />
            Need an account? Contact a <span className="font-medium text-admin-charcoal">Super Admin</span>.
          </p>
        </div>
      </div>
    </div>
  );
}
