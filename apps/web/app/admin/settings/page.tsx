'use client';

import { useCallback, useEffect, useState } from 'react';
import { Panel, SkeletonLine } from '@/components/admin/AdminPrimitives';
import { useAdmin } from '@/components/admin/AdminProvider';
import { PasswordForm } from '@/components/admin/PasswordForm';
import { AccountPanel } from '@/components/admin/settings/AccountPanel';
import { ReservationSwitches } from '@/components/admin/settings/ReservationSwitches';
import { SettingsForm } from '@/components/admin/settings/SettingsForm';
import type { AdminSettings } from '@/lib/admin/types';

const SECURITY_FACTS = [
  'Your password is stored in a scrambled form that nobody can read, including URJ staff.',
  'You are signed out automatically 12 hours after signing in.',
  'Repeated wrong passwords pause sign-in for a while.',
  'Nobody can create an administrator account from the public website.'
];

export default function AdminSettingsPage() {
  const { hasPermission } = useAdmin();
  const canManage = hasPermission('settings:manage');
  const [settings, setSettings] = useState<AdminSettings | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const res = await fetch('/api/admin/settings', { credentials: 'same-origin', cache: 'no-store' });
      const body = (await res.json()) as { data?: AdminSettings };
      if (!res.ok || !body.data) throw new Error('No settings');
      setSettings(body.data);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    if (canManage) void load();
  }, [canManage, load]);

  return (
    <div className="space-y-6">
      {!canManage ? (
        <p className="rounded-sm border border-admin-line bg-white px-5 py-4 text-xs text-admin-muted">
          Business settings can only be changed by a super administrator. You can manage your own account here.
        </p>
      ) : failed ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-admin-wine/30 bg-admin-wine/5 px-5 py-4 text-xs text-admin-wine">
          The business settings could not be loaded.
          <button type="button" onClick={() => void load()} className="font-medium underline underline-offset-2">
            Try again
          </button>
        </div>
      ) : !settings ? (
        <div className="space-y-3 rounded-sm border border-admin-line bg-white p-5" aria-label="Loading settings">
          <SkeletonLine className="h-5 w-48" />
          <SkeletonLine className="h-10 w-full" />
          <SkeletonLine className="h-10 w-full" />
        </div>
      ) : (
        <>
          {!settings.canSave ? (
            <p role="status" className="rounded-sm border border-amber-700/20 bg-amber-50 px-5 py-4 text-xs text-amber-900">
              These settings cannot be changed yet, because this database still needs an update (migration 0010).
            </p>
          ) : null}
          <div className="grid min-w-0 items-start gap-6 xl:grid-cols-2">
            <Panel kicker="Shown on the website" title="Business details">
              <p className="px-5 pt-5 text-xs leading-relaxed text-admin-muted">
                Shown on the Contact page and at the bottom of every page. Leave a field empty to hide it. Changes can take a few minutes to appear.
              </p>
              <SettingsForm
                settings={settings}
                onSaved={setSettings}
                savedText="Business details saved."
                fields={[
                  { key: 'contactPhone', label: 'Phone', kind: 'tel', maxLength: 40 },
                  { key: 'contactWhatsapp', label: 'WhatsApp', kind: 'tel', maxLength: 40, hint: 'Start with + and the country code, for example +233.' },
                  { key: 'contactEmail', label: 'Email', kind: 'email', maxLength: 254 },
                  { key: 'contactAddress', label: 'Address', kind: 'multiline', maxLength: 300 }
                ]}
              />
            </Panel>

            <div className="min-w-0 space-y-6">
              <Panel kicker="Hotels and apartments" title="Reservation requests">
                <ReservationSwitches settings={settings} onSaved={setSettings} />
              </Panel>
              <Panel kicker="Store" title="Currency and stock">
                <SettingsForm
                  settings={settings}
                  onSaved={setSettings}
                  savedText="Store settings saved."
                  fields={[
                    { key: 'primaryCurrency', label: 'Main currency', kind: 'currency', maxLength: 3, hint: 'Used for new products. Prices you have already set do not change.' },
                    { key: 'lowStockThreshold', label: 'Low-stock level', kind: 'number', hint: 'An item with this many units left, or fewer, is marked as low stock.' }
                  ]}
                />
              </Panel>
              <Panel kicker="Store" title="Delivery, tax and payment">
                <p className="px-5 pt-5 text-xs leading-relaxed text-admin-muted">
                  {!settings.canSetCharges
                    ? 'These cannot be set yet, because this database still needs an update (migration 0011).'
                    : !settings.paystackReady
                      ? 'Paystack is not connected, so checkout sends an order request and takes no payment.'
                      : settings.deliveryCharge === null || settings.taxPercent === null
                        ? 'Enter both amounts to take payment at checkout. While one is empty, checkout only sends an order request.'
                        : `Checkout takes payment through Paystack for products priced in ${settings.primaryCurrency}.${settings.paystackTest ? ' Test mode: no real money is taken.' : ''}`}
                </p>
                <SettingsForm
                  settings={settings}
                  onSaved={setSettings}
                  savedText="Delivery and tax saved."
                  disabled={!settings.canSetCharges}
                  fields={[
                    { key: 'deliveryCharge', label: `Delivery charge (${settings.primaryCurrency})`, kind: 'decimal', maxLength: 11, hint: 'Added once per delivered order. Enter 0 for free delivery. Collection is always free.' },
                    { key: 'taxPercent', label: 'Tax (%)', kind: 'decimal', maxLength: 6, hint: 'Added to the item total, not to delivery. Enter 0 for no tax.' }
                  ]}
                />
              </Panel>
              <Panel kicker="Staff only" title="Notifications">
                <SettingsForm
                  settings={settings}
                  onSaved={setSettings}
                  savedText="Staff alert email saved."
                  fields={[
                    {
                      key: 'staffAlertEmail',
                      label: 'Staff alert email',
                      kind: 'email',
                      maxLength: 254,
                      hint: settings.emailReady
                        ? 'Gets an email for each website enquiry, paid order, order request and payment that needs checking. Replies go to the customer. Hotel and apartment reservation requests are not emailed yet.'
                        : 'Where enquiry and order alerts will be sent. Email sending is not connected yet, so nothing is sent for now.'
                    }
                  ]}
                />
              </Panel>
            </div>
          </div>
        </>
      )}

      <div className="grid min-w-0 items-start gap-6 xl:grid-cols-2">
        <AccountPanel />
        <div className="min-w-0 space-y-6">
          <Panel kicker="Your account" title="Change password">
            <div className="p-5">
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
          <Panel kicker="Security" title="How your account is protected">
            <ul className="list-disc space-y-2 p-5 pl-9 text-xs leading-relaxed text-admin-charcoal">
              {SECURITY_FACTS.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
