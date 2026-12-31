'use client';

import { useState } from 'react';
import { apiErrorMessage, FeedbackBanner } from '@/components/admin/AdminDialog';
import { ConfirmDialog } from '@/components/admin/AdminPrimitives';
import type { AdminSettings } from '@/lib/admin/types';
import { saveSettings } from './SettingsForm';

const SWITCHES = [
  { key: 'hotelReservationsOpen', label: 'Hotel reservation requests', noun: 'hotel' },
  { key: 'apartmentReservationsOpen', label: 'Apartment reservation requests', noun: 'apartment' }
] as const;

/** Opens or closes reservation requests. Both directions are confirmed, because customers see the change at once. */
export function ReservationSwitches({ settings, onSaved }: { settings: AdminSettings; onSaved: (settings: AdminSettings) => void }) {
  const [asking, setAsking] = useState<(typeof SWITCHES)[number] | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'positive' | 'negative'; text: string } | null>(null);
  const opening = asking ? !settings[asking.key] : false;

  const apply = async () => {
    if (!asking) return;
    setBusy(true);
    try {
      onSaved(await saveSettings({ [asking.key]: opening }));
      setFeedback({ tone: 'positive', text: `${asking.label} are now ${opening ? 'open' : 'closed'}.` });
    } catch (body) {
      setFeedback({ tone: 'negative', text: apiErrorMessage(body, 'The change could not be saved. Please try again.') });
    } finally {
      setBusy(false);
      setAsking(null);
    }
  };

  return (
    <div className="space-y-4 p-5">
      <ul className="divide-y divide-admin-line border-y border-admin-line">
        {SWITCHES.map((item) => {
          const open = settings[item.key];
          return (
            <li key={item.key} className="flex items-center justify-between gap-4 py-4">
              <div className="min-w-0">
                <p id={`switch-${item.key}`} className="text-sm font-medium text-admin-obsidian">
                  {item.label}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-admin-muted">
                  {open ? `Open. Guests can ask for a stay at any published ${item.noun}.` : 'Closed. Guests can send a general enquiry instead.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={open}
                aria-labelledby={`switch-${item.key}`}
                disabled={!settings.canSave || busy}
                onClick={() => setAsking(item)}
                className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-obsidian/40 focus-visible:ring-offset-2 disabled:opacity-50 ${
                  open ? 'border-emerald-800 bg-emerald-800' : 'border-admin-muted bg-admin-linen'
                }`}
              >
                <span aria-hidden className={`absolute left-[3px] top-[3px] h-5 w-5 rounded-full transition-transform motion-reduce:transition-none ${open ? 'translate-x-5 bg-white' : 'bg-admin-charcoal'}`} />
              </button>
            </li>
          );
        })}
      </ul>
      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />
      <ConfirmDialog
        open={asking !== null}
        title={asking ? `${opening ? 'Open' : 'Close'} ${asking.label.toLowerCase()}?` : ''}
        description={
          opening
            ? `Guests will be able to ask for a stay at any published ${asking?.noun}. Open this only when URJ is ready to answer them. A request is not a booking: staff confirm availability and the rate.`
            : 'Guests will no longer be able to send new requests. Requests already received are kept.'
        }
        confirmLabel={opening ? 'Open requests' : 'Close requests'}
        busy={busy}
        onConfirm={apply}
        onCancel={() => setAsking(null)}
      />
    </div>
  );
}
