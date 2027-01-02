'use client';

import { useState, type FormEvent } from 'react';
import { apiErrorMessage } from '@/components/admin/AdminDialog';
import { SignedOutCard } from '@/components/admin/SignedOutCard';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const res = await fetch('/api/admin/auth/forgot-password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ email: email.trim() })
      });
      if (res.ok) setSent(true);
      else setError(apiErrorMessage(await res.json().catch(() => null), 'The link could not be requested. Please try again.'));
    } catch {
      setError('Could not reach the administration API.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SignedOutCard title="Forgot your password?" intro="Enter your administrator email address and we will send you a link to choose a new password.">
      {sent ? (
        <div role="status" className="text-sm leading-relaxed text-admin-charcoal">
          <p className="font-medium text-admin-obsidian">Check your email</p>
          <p className="mt-2 break-words">
            If {email.trim()} belongs to an active administrator, a link is on its way. It works once and expires in 30 minutes.
          </p>
          <p className="mt-2 text-xs text-admin-muted">Nothing after a few minutes? Look in your spam folder, or ask a super administrator to reset your password.</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <div>
            <label htmlFor="forgot-email" className="block text-xs font-medium text-admin-charcoal">
              Email address
            </label>
            <input
              id="forgot-email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'forgot-error' : undefined}
              className="mt-1.5 block w-full rounded-sm border border-admin-line bg-white px-3.5 py-2.5 text-sm text-admin-obsidian focus:border-admin-obsidian focus:outline-none focus:ring-2 focus:ring-admin-obsidian/10"
            />
            {error ? (
              <p id="forgot-error" role="alert" className="mt-1.5 text-xs text-admin-wine">
                {error}
              </p>
            ) : null}
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-sm bg-admin-obsidian px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-admin-charcoal disabled:cursor-not-allowed disabled:opacity-65"
          >
            {busy ? 'Sending…' : 'Send the link'}
          </button>
        </form>
      )}
    </SignedOutCard>
  );
}
