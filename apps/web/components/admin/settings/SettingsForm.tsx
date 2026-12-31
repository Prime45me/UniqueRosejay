'use client';

import { useState, type FormEvent } from 'react';
import { apiErrorMessage, FeedbackBanner } from '@/components/admin/AdminDialog';
import { NumberStepper } from '@/components/ui/NumberStepper';
import type { AdminSettings } from '@/lib/admin/types';

type SettingKey = 'contactEmail' | 'contactPhone' | 'contactWhatsapp' | 'contactAddress' | 'staffAlertEmail' | 'primaryCurrency' | 'lowStockThreshold' | 'deliveryCharge' | 'taxPercent';

export interface SettingField {
  key: SettingKey;
  label: string;
  hint?: string;
  kind?: 'text' | 'email' | 'tel' | 'multiline' | 'currency' | 'number' | 'decimal';
  maxLength?: number;
}

const inputClass =
  'mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-sm text-admin-obsidian placeholder:text-admin-muted focus:border-admin-obsidian focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-obsidian/20 aria-[invalid=true]:border-admin-wine';
export const primaryButton = 'min-h-[40px] rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white hover:bg-admin-charcoal disabled:cursor-not-allowed disabled:opacity-50';

/** Sends a change and returns the saved settings, or throws the API's response body. */
export async function saveSettings(change: Partial<AdminSettings>): Promise<AdminSettings> {
  const res = await fetch('/api/admin/settings', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(change)
  });
  const body = (await res.json().catch(() => null)) as { data?: AdminSettings } | null;
  if (!res.ok || !body?.data) throw body;
  return body.data;
}

/** One group of settings with its own save button. Only fields that were edited are sent. */
export function SettingsForm({ settings, fields, savedText, onSaved, disabled = false }: { settings: AdminSettings; fields: SettingField[]; savedText: string; disabled?: boolean; onSaved: (settings: AdminSettings) => void }) {
  const read = (source: AdminSettings) => Object.fromEntries(fields.map(({ key }) => [key, String(source[key] ?? '')])) as Record<SettingKey, string>;
  const [values, setValues] = useState(() => read(settings));
  const [errors, setErrors] = useState<Partial<Record<SettingKey, string>>>({});
  const [feedback, setFeedback] = useState<{ tone: 'positive' | 'negative'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const saved = read(settings);
  const changed = fields.filter(({ key }) => values[key].trim() !== saved[key]);

  const change = (key: SettingKey, value: string) => {
    setValues((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: undefined }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving || !changed.length) return;
    setSaving(true);
    setFeedback(null);
    try {
      const next = await saveSettings(
        Object.fromEntries(
          changed.map(({ key, kind }) => [key, kind === 'number' ? (values[key].trim() ? Number(values[key]) : null) : values[key].trim()])
        )
      );
      onSaved(next);
      setValues(read(next));
      setErrors({});
      setFeedback({ tone: 'positive', text: savedText });
    } catch (body) {
      const details = (body as { error?: { details?: { path?: string; message?: string }[] } } | null)?.error?.details;
      const found = Object.fromEntries((Array.isArray(details) ? details : []).map(({ path, message }) => [path, message]));
      setErrors(found);
      const first = fields.find(({ key }) => found[key]);
      if (first) document.getElementById(`setting-${first.key}`)?.focus();
      setFeedback({ tone: 'negative', text: first ? 'Please correct the highlighted field.' : apiErrorMessage(body, 'The settings could not be saved. Please try again.') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4 p-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {fields.map(({ key, label, hint, kind = 'text', maxLength }) => {
          const id = `setting-${key}`;
          const error = errors[key];
          const shared = {
            id,
            value: values[key],
            maxLength,
            disabled: disabled || !settings.canSave,
            'aria-invalid': error ? (true as const) : undefined,
            'aria-describedby': error || hint ? `${id}-note` : undefined
          };
          return (
            <div key={key} className={`min-w-0 ${kind === 'multiline' ? 'sm:col-span-2' : ''}`}>
              <label htmlFor={id} className="block text-xs font-medium text-admin-charcoal">
                {label}
              </label>
              {kind === 'multiline' ? (
                <textarea {...shared} rows={3} onChange={(event) => change(key, event.target.value)} className={inputClass} />
              ) : kind === 'number' ? (
                <div className="mt-1 max-w-[200px]">
                  <NumberStepper {...shared} maxLength={undefined} min={1} max={999} unit="units" onValueChange={(value) => change(key, value)} />
                </div>
              ) : (
                <input
                  {...shared}
                  type={kind === 'email' || kind === 'tel' ? kind : 'text'}
                  inputMode={kind === 'decimal' ? 'decimal' : undefined}
                  autoComplete="off"
                  onChange={(event) => change(key, kind === 'currency' ? event.target.value.toUpperCase() : event.target.value)}
                  className={`${inputClass} ${kind === 'currency' || kind === 'decimal' ? 'max-w-[200px] font-mono' : ''}`}
                />
              )}
              {error || hint ? (
                <p id={`${id}-note`} className={`mt-1 text-xs leading-relaxed ${error ? 'text-admin-wine' : 'text-admin-muted'}`}>
                  {error ?? hint}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />
      <div className="flex justify-end">
        <button type="submit" disabled={saving || !changed.length || disabled || !settings.canSave} className={primaryButton}>
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </form>
  );
}
