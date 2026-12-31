'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { apiErrorMessage, FeedbackBanner } from '@/components/admin/AdminDialog';
import { ConfirmDialog, Panel, SkeletonLine, StatusPill } from '@/components/admin/AdminPrimitives';
import { useAdmin } from '@/components/admin/AdminProvider';
import { formatDateTime, formatRole } from '@/lib/admin/format';
import type { AdminOwnSession } from '@/lib/admin/types';
import { primaryButton } from './SettingsForm';

/** "Chrome on Windows". Browsers report this themselves, so it is a hint for the reader and nothing more. */
function deviceName(userAgent: string | null): string {
  if (!userAgent) return 'Unknown device';
  const find = (names: [RegExp, string][]) => names.find(([pattern]) => pattern.test(userAgent))?.[1];
  const browser = find([[/Edg\//, 'Edge'], [/OPR\//, 'Opera'], [/SamsungBrowser/, 'Samsung Internet'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']]);
  const system = find([[/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Mac OS X/, 'Mac'], [/Linux/, 'Linux']]);
  return [browser ?? 'Unknown browser', system].filter(Boolean).join(' on ');
}

type Feedback = { tone: 'positive' | 'negative'; text: string } | null;

export function AccountPanel() {
  const { admin, hasPermission, refresh } = useAdmin();
  const [name, setName] = useState(admin?.fullName ?? '');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [sessions, setSessions] = useState<AdminOwnSession[] | null>(null);
  const [sessionsFailed, setSessionsFailed] = useState(false);
  const [asking, setAsking] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    fetch('/api/admin/auth/sessions', { credentials: 'same-origin', cache: 'no-store' })
      .then(async (res) => {
        const body = (await res.json()) as { data?: AdminOwnSession[] };
        if (!res.ok || !body.data) throw new Error('No sessions');
        setSessions(body.data);
      })
      .catch(() => setSessionsFailed(true));
  }, []);

  if (!admin) return null;

  const saveName = async (event: FormEvent) => {
    event.preventDefault();
    if (name.trim().length < 2) {
      setFeedback({ tone: 'negative', text: 'Enter your full name.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/users/${admin.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ fullName: name.trim() })
      });
      if (!res.ok) {
        setFeedback({ tone: 'negative', text: apiErrorMessage(await res.json().catch(() => null), 'Your name could not be saved.') });
        return;
      }
      await refresh();
      setFeedback({ tone: 'positive', text: 'Your name has been saved.' });
    } catch {
      setFeedback({ tone: 'negative', text: 'Could not reach the administration API.' });
    } finally {
      setSaving(false);
    }
  };

  const signOutEverywhere = async () => {
    setSigningOut(true);
    try {
      const res = await fetch('/api/admin/auth/sign-out-everywhere', { method: 'POST', credentials: 'same-origin' });
      if (!res.ok) throw new Error('Not signed out');
      // A full page load drops every piece of signed-in state held in memory.
      window.location.assign('/admin/login');
    } catch {
      setSigningOut(false);
      setAsking(false);
      setFeedback({ tone: 'negative', text: 'You could not be signed out. Please try again.' });
    }
  };

  return (
    <Panel kicker="Your account" title="Name and sign-ins">
      <div className="space-y-6 p-5">
        <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />
        {hasPermission('admins:manage') ? (
          <form onSubmit={saveName} noValidate className="flex flex-wrap items-end gap-3">
            <div className="min-w-0 flex-1 basis-56">
              <label htmlFor="account-name" className="block text-xs font-medium text-admin-charcoal">
                Your name
              </label>
              <input
                id="account-name"
                value={name}
                maxLength={160}
                autoComplete="name"
                onChange={(event) => setName(event.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-sm border border-admin-line px-3 py-2 text-sm text-admin-obsidian focus:border-admin-obsidian focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-obsidian/20"
              />
            </div>
            <button type="submit" disabled={saving || name.trim() === admin.fullName} className={primaryButton}>
              {saving ? 'Saving…' : 'Save name'}
            </button>
          </form>
        ) : (
          <p className="text-sm text-admin-obsidian">
            {admin.fullName}
            <span className="mt-0.5 block text-xs text-admin-muted">A super administrator can change your name.</span>
          </p>
        )}
        <p className="break-words text-xs text-admin-muted">
          Signed in as {admin.email} ({formatRole(admin.role)}).
        </p>

        <div>
          <h3 className="text-sm font-medium text-admin-obsidian">Where you are signed in</h3>
          {sessionsFailed ? (
            <p className="mt-2 text-xs text-admin-muted">Your sign-ins could not be loaded.</p>
          ) : !sessions ? (
            <SkeletonLine className="mt-3 h-10 w-full" />
          ) : (
            <ul className="mt-2 divide-y divide-admin-line border-y border-admin-line">
              {sessions.map((session, index) => (
                <li key={`${session.createdAt}-${index}`} className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs">
                  <div>
                    <p className="font-medium text-admin-obsidian">{deviceName(session.userAgent)}</p>
                    <p className="mt-0.5 text-admin-muted">
                      Signed in {formatDateTime(session.createdAt)}. Last used {formatDateTime(session.lastSeenAt)}.
                    </p>
                  </div>
                  {session.current ? <StatusPill label="This device" tone="positive" /> : null}
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            onClick={() => setAsking(true)}
            className="mt-4 min-h-[40px] rounded-sm border border-admin-wine/40 px-4 py-2 text-xs font-medium text-admin-wine hover:bg-admin-wine/5"
          >
            Sign out everywhere
          </button>
        </div>
      </div>
      <ConfirmDialog
        open={asking}
        title="Sign out everywhere?"
        description="You will be signed out on every device, including this one. If you think someone else knows your password, change it as well."
        confirmLabel="Sign out everywhere"
        destructive
        busy={signingOut}
        onConfirm={signOutEverywhere}
        onCancel={() => setAsking(false)}
      />
    </Panel>
  );
}
