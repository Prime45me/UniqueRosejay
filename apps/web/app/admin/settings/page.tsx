'use client';

import { Panel, StatusPill } from '@/components/admin/AdminPrimitives';
import { useAdmin } from '@/components/admin/AdminProvider';
import { PasswordForm } from '@/components/admin/PasswordForm';
import { formatRole } from '@/lib/admin/format';

export default function AdminSettingsPage() {
  const { admin } = useAdmin();
  const isSuperAdmin = admin?.role === 'super_admin';

  const securityItems = [
    {
      label: 'Password hashing',
      value: 'scrypt (N=16384, r=8, p=1, random 16-byte salt)',
      status: 'Active'
    },
    {
      label: 'Session storage',
      value: 'Server-side opaque tokens in PostgreSQL (SHA-256 hash only)',
      status: 'Active'
    },
    {
      label: 'Cookie protection',
      value: 'HttpOnly, SameSite=Lax, Secure in production, 12-hour TTL',
      status: 'Active'
    },
    {
      label: 'Brute-force protection',
      value: 'Dedicated login rate limiter + Origin allowlist CSRF checks',
      status: 'Active'
    },
    {
      label: 'Public admin signup',
      value: 'Disabled — first admin provisioned via secure CLI only',
      status: 'Enforced'
    }
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-sm border border-admin-line bg-white px-6 py-5">
        <div>
          <div className="flex items-center gap-2.5">
            {admin ? <StatusPill label={formatRole(admin.role)} tone="wine" /> : null}
          </div>
          <p className="mt-2 max-w-2xl text-sm text-admin-muted">
            Change your password and review the security configuration. Editable enterprise settings (currencies, tax policies, notification routing) are deferred until business rules are confirmed.
          </p>
        </div>
      </div>

      <Panel kicker="Your Account" title="Change password">
        <div className="max-w-md p-5">
          <p className="mb-4 text-xs leading-relaxed text-admin-muted">
            Changing your password signs you out on every device, including this one. You then sign in with the new password.
          </p>
          <PasswordForm
            endpoint="/api/admin/auth/password"
            idPrefix="change-password"
            newPasswordLabel="New password"
            submitLabel="Change password"
            // A full page load drops every piece of signed-in state held in memory.
            onSuccess={() => window.location.assign('/admin/login?notice=password-changed')}
          />
        </div>
      </Panel>

      <Panel kicker="Security Posture" title="Authentication & session controls">
        <ul className="divide-y divide-admin-line">
          {securityItems.map((item) => (
            <li key={item.label} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-xs">
              <div>
                <p className="font-medium text-admin-obsidian">{item.label}</p>
                <p className="mt-0.5 text-admin-muted">{item.value}</p>
              </div>
              <StatusPill label={item.status} tone="positive" />
            </li>
          ))}
        </ul>
      </Panel>

      <Panel kicker="Session Context" title="Current administrator permissions">
        <div className="p-5">
          <p className="text-xs text-admin-muted">
            Signed in as <span className="font-mono text-admin-obsidian">{admin?.email}</span> with role{' '}
            <span className="font-medium text-admin-obsidian">{admin ? formatRole(admin.role) : '—'}</span>.
            {!isSuperAdmin ? ' Enterprise settings management is restricted to Super Admin accounts.' : ''}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {(admin?.permissions ?? []).map((perm) => (
              <span
                key={perm}
                className="rounded-sm border border-admin-line bg-admin-linen/65 px-2.5 py-1 font-mono text-[10px] text-admin-charcoal"
              >
                {perm}
              </span>
            ))}
          </div>
        </div>
      </Panel>
    </div>
  );
}
