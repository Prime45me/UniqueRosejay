'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AdminDialog } from '@/components/admin/AdminDialog';
import { ConfirmDialog, EmptyState, Panel, SkeletonLine, StatusPill } from '@/components/admin/AdminPrimitives';
import { useAdmin } from '@/components/admin/AdminProvider';
import { PasswordForm } from '@/components/admin/PasswordForm';
import { Icon } from '@/components/ui/Icon';
import { formatAuditAction, formatDateTime, formatRole } from '@/lib/admin/format';
import type { AdminAuditEntry, AdminRole, AdminStatus, AdminUserSummary } from '@/lib/admin/types';

interface PendingAction {
  user: AdminUserSummary;
  type: 'role' | 'status';
  nextValue: AdminRole | AdminStatus;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
}

export default function AdminUsersPage() {
  const { admin, hasPermission } = useAdmin();
  const canRead = hasPermission('admins:read');
  const canManage = hasPermission('admins:manage');

  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState('');
  const [createEmail, setCreateEmail] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [createRole, setCreateRole] = useState<AdminRole>('admin');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [resetUser, setResetUser] = useState<AdminUserSummary | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'positive' | 'negative'; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!canRead) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [usersRes, auditRes] = await Promise.all([
        fetch('/api/admin/users', { credentials: 'same-origin', cache: 'no-store' }),
        fetch('/api/admin/audit-logs?limit=25', { credentials: 'same-origin', cache: 'no-store' })
      ]);
      const usersBody = (await usersRes.json().catch(() => null)) as {
        data?: AdminUserSummary[];
        error?: { message?: string };
      } | null;
      const auditBody = (await auditRes.json().catch(() => null)) as {
        data?: AdminAuditEntry[];
      } | null;

      if (!usersRes.ok || !usersBody?.data) {
        setError(usersBody?.error?.message ?? 'Unable to load administrators.');
        return;
      }
      setUsers(usersBody.data);
      setAuditLogs(auditBody?.data ?? []);
    } catch {
      setError('Could not reach the administration API.');
    } finally {
      setLoading(false);
    }
  }, [canRead]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!canRead) {
    return (
      <Panel kicker="Access Control" title="Restricted section">
        <EmptyState
          icon="lock"
          title="Super Admin access required"
          description="Viewing administrator accounts, provisioning staff access, and inspecting enterprise audit logs are restricted to Super Admin accounts."
        />
      </Panel>
    );
  }

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          fullName: createName.trim(),
          email: createEmail.trim(),
          password: createPassword,
          role: createRole
        })
      });
      const body = (await res.json().catch(() => null)) as {
        data?: AdminUserSummary;
        error?: { message?: string; details?: { message: string }[] };
      } | null;
      if (!res.ok) {
        const detailMsg = body?.error?.details?.[0]?.message;
        setCreateError(detailMsg ?? body?.error?.message ?? 'Unable to create administrator.');
        return;
      }
      setCreateOpen(false);
      setCreateName('');
      setCreateEmail('');
      setCreatePassword('');
      setCreateRole('admin');
      setFeedback({ tone: 'positive', text: `Created administrator account for ${body?.data?.email}.` });
      await load();
    } catch {
      setCreateError('Could not reach the administration API.');
    } finally {
      setCreating(false);
    }
  };

  const executePendingAction = async () => {
    if (!pendingAction) return;
    setActionBusy(true);
    setFeedback(null);
    try {
      const payload =
        pendingAction.type === 'role'
          ? { role: pendingAction.nextValue }
          : { status: pendingAction.nextValue };
      const res = await fetch(`/api/admin/users/${pendingAction.user.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(payload)
      });
      const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      if (!res.ok) {
        setFeedback({ tone: 'negative', text: body?.error?.message ?? 'Action could not be completed.' });
        return;
      }
      setFeedback({ tone: 'positive', text: `Updated ${pendingAction.user.email}.` });
      await load();
    } catch {
      setFeedback({ tone: 'negative', text: 'Could not reach the administration API.' });
    } finally {
      setActionBusy(false);
      setPendingAction(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonLine className="h-64" />
        <SkeletonLine className="h-64" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {feedback ? (
        <div
          role={feedback.tone === 'negative' ? 'alert' : 'status'}
          className={`flex items-center justify-between rounded-sm border px-4 py-3 text-xs ${
            feedback.tone === 'positive'
              ? 'border-emerald-700/20 bg-emerald-50 text-emerald-900'
              : 'border-admin-wine/30 bg-admin-wine/5 text-admin-wine'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="font-mono text-[10px] uppercase">
            Dismiss
          </button>
        </div>
      ) : null}

      <Panel
        kicker="Access Control"
        title={`Administrators (${users.length})`}
        action={
          canManage ? (
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-sm bg-admin-obsidian px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-admin-charcoal"
            >
              <Icon name="plus" className="h-3.5 w-3.5" />
              Add administrator
            </button>
          ) : undefined
        }
      >
        {error ? (
          <EmptyState icon="alert" title="Unable to load administrators" description={error} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-admin-line bg-admin-linen/45 font-mono text-[10px] uppercase tracking-[0.15em] text-admin-muted">
                  <th className="px-5 py-3 font-medium">Administrator</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Sessions</th>
                  <th className="px-4 py-3 font-medium">Last sign-in</th>
                  <th className="px-5 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-admin-line">
                {users.map((u) => {
                  const isSelf = u.id === admin?.id;
                  const nextRole: AdminRole = u.role === 'super_admin' ? 'admin' : 'super_admin';
                  const nextStatus: AdminStatus = u.status === 'active' ? 'inactive' : 'active';
                  return (
                    <tr key={u.id} className="hover:bg-admin-linen/25">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-admin-obsidian">
                          {u.fullName}
                          {isSelf ? (
                            <span className="ml-2 font-mono text-[10px] uppercase tracking-[0.12em] text-admin-subtle">
                              You
                            </span>
                          ) : null}
                        </p>
                        <p className="font-mono text-[11px] text-admin-muted">{u.email}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusPill label={formatRole(u.role)} tone={u.role === 'super_admin' ? 'wine' : 'neutral'} />
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusPill
                          label={u.status}
                          tone={u.status === 'active' ? 'positive' : 'negative'}
                        />
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-admin-charcoal">
                        {u.activeSessions}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-[11px] text-admin-muted">
                        {formatDateTime(u.lastLoginAt)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {isSelf ? (
                          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-admin-subtle">
                            Protected
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setPendingAction({
                                  user: u,
                                  type: 'role',
                                  nextValue: nextRole,
                                  title: `Change role to ${formatRole(nextRole)}?`,
                                  description: `This updates ${u.email} from ${formatRole(u.role)} to ${formatRole(nextRole)}. Permission changes take effect immediately on the next request.`,
                                  confirmLabel: `Set ${formatRole(nextRole)}`,
                                  destructive: u.role === 'super_admin'
                                })
                              }
                              className="whitespace-nowrap rounded-sm border border-admin-line px-2.5 py-1 text-[11px] font-medium text-admin-charcoal hover:bg-admin-linen"
                            >
                              Make {formatRole(nextRole)}
                            </button>
                            <button
                              type="button"
                              onClick={() => setResetUser(u)}
                              aria-label={`Reset password for ${u.fullName}`}
                              className="whitespace-nowrap rounded-sm border border-admin-line px-2.5 py-1 text-[11px] font-medium text-admin-charcoal hover:bg-admin-linen"
                            >
                              Reset password
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingAction({
                                  user: u,
                                  type: 'status',
                                  nextValue: nextStatus,
                                  title: nextStatus === 'active' ? 'Reactivate administrator?' : 'Deactivate administrator?',
                                  description:
                                    nextStatus === 'active'
                                      ? `${u.email} will be permitted to sign in again.`
                                      : `${u.email} will be signed out immediately and all active sessions will be revoked.`,
                                  confirmLabel: nextStatus === 'active' ? 'Reactivate' : 'Deactivate',
                                  destructive: nextStatus !== 'active'
                                })
                              }
                              className={`rounded-sm border px-2.5 py-1 text-[11px] font-medium ${
                                nextStatus === 'active'
                                  ? 'border-emerald-700/30 text-emerald-800 hover:bg-emerald-50'
                                  : 'border-admin-wine/30 text-admin-wine hover:bg-admin-wine/5'
                              }`}
                            >
                              {nextStatus === 'active' ? 'Reactivate' : 'Deactivate'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel
        kicker="Security Ledger"
        title={`Recent audit events (${auditLogs.length})`}
        action={
          <Link href="/admin/audit" className="font-mono text-[10px] uppercase tracking-[0.14em] text-admin-charcoal hover:text-admin-wine">
            Open full audit log →
          </Link>
        }
      >
        {auditLogs.length === 0 ? (
          <EmptyState icon="shield" title="No audit events" description="Recorded administrative actions will appear here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[660px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-admin-line bg-admin-linen/45 font-mono text-[10px] uppercase tracking-[0.15em] text-admin-muted">
                  <th className="px-5 py-3 font-medium">Action</th>
                  <th className="px-4 py-3 font-medium">Actor</th>
                  <th className="px-4 py-3 font-medium">Entity</th>
                  <th className="px-5 py-3 text-right font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-admin-line">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-admin-linen/25">
                    <td className="px-5 py-3">
                      <p className="font-medium text-admin-obsidian">{formatAuditAction(log.action)}</p>
                      <p className="font-mono text-[10px] text-admin-subtle">{log.action}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-admin-charcoal">{log.actorLabel}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-admin-muted">
                      {log.entityType}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-[11px] text-admin-muted">
                      {formatDateTime(log.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {/* Create administrator modal */}
      {createOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-admin-obsidian/55 px-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-admin-title"
        >
          <div className="w-full max-w-md rounded-sm border border-admin-line bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-admin-wine">Provisioning</p>
                <h3 id="create-admin-title" className="mt-1 font-display text-2xl font-semibold text-admin-obsidian">
                  Add administrator
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="rounded-sm p-1 text-admin-muted hover:bg-admin-linen hover:text-admin-obsidian"
              >
                <Icon name="close" className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-5 space-y-4">
              {createError ? (
                <div role="alert" className="rounded-sm border border-admin-wine/30 bg-admin-wine/5 px-3 py-2.5 text-xs text-admin-wine">
                  {createError}
                </div>
              ) : null}

              <div>
                <label htmlFor="new-admin-name" className="block text-xs font-medium text-admin-charcoal">
                  Full name
                </label>
                <input
                  id="new-admin-name"
                  required
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-sm text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="new-admin-email" className="block text-xs font-medium text-admin-charcoal">
                  Email address
                </label>
                <input
                  id="new-admin-email"
                  type="email"
                  required
                  value={createEmail}
                  onChange={(e) => setCreateEmail(e.target.value)}
                  className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-sm text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="new-admin-password" className="block text-xs font-medium text-admin-charcoal">
                  Temporary password
                </label>
                <input
                  id="new-admin-password"
                  type="password"
                  required
                  minLength={12}
                  value={createPassword}
                  onChange={(e) => setCreatePassword(e.target.value)}
                  placeholder="Min 12 chars, upper/lower/number"
                  className="mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-sm text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="new-admin-role" className="block text-xs font-medium text-admin-charcoal">
                  Role
                </label>
                <select
                  id="new-admin-role"
                  value={createRole}
                  onChange={(e) => setCreateRole(e.target.value as AdminRole)}
                  className="mt-1 w-full rounded-sm border border-admin-line bg-white px-3 py-2 text-sm text-admin-obsidian focus:border-admin-obsidian focus:outline-none"
                >
                  <option value="admin">Admin — operational workspace access</option>
                  <option value="super_admin">Super Admin — full access &amp; provisioning</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-sm border border-admin-line px-4 py-2 text-xs font-medium text-admin-charcoal hover:bg-admin-linen"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white hover:bg-admin-charcoal disabled:opacity-60"
                >
                  {creating ? 'Creating…' : 'Create account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <AdminDialog
        open={Boolean(resetUser)}
        onClose={() => setResetUser(null)}
        labelledBy="reset-password-title"
        describedBy="reset-password-description"
        busy={resetBusy}
      >
        <h3 id="reset-password-title" className="font-display text-2xl font-semibold text-admin-obsidian">
          Reset password
        </h3>
        <p id="reset-password-description" className="mb-5 mt-2 text-sm leading-relaxed text-admin-muted">
          Set a new password for {resetUser?.email}. They are signed out everywhere immediately. No email is sent, so share the
          new password with them privately and ask them to change it in Settings.
        </p>
        {resetUser ? (
          <PasswordForm
            endpoint={`/api/admin/users/${resetUser.id}/password`}
            idPrefix="reset-password"
            newPasswordLabel={`New password for ${resetUser.fullName}`}
            submitLabel="Reset password"
            onBusyChange={setResetBusy}
            onCancel={() => setResetUser(null)}
            onSuccess={() => {
              setFeedback({ tone: 'positive', text: `Password reset for ${resetUser.email}. Their sessions were signed out.` });
              setResetUser(null);
              void load();
            }}
          />
        ) : null}
      </AdminDialog>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.title ?? ''}
        description={pendingAction?.description ?? ''}
        confirmLabel={pendingAction?.confirmLabel ?? 'Confirm'}
        destructive={pendingAction?.destructive}
        busy={actionBusy}
        onConfirm={executePendingAction}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
}
