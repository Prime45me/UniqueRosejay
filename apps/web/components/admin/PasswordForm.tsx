'use client';

import { useState, type FormEvent } from 'react';
import { apiErrorMessage } from '@/components/admin/AdminDialog';

const inputClass =
  'mt-1 w-full rounded-sm border border-admin-line px-3 py-2 text-sm text-admin-obsidian focus:border-admin-obsidian focus:outline-none focus-visible:ring-2 focus-visible:ring-admin-obsidian/20';

/** Mirrors validatePasswordStrength in the API, which remains the authority. */
function passwordProblem(password: string): string | null {
  if (password.length < 12) return 'Use at least 12 characters.';
  if (password.length > 128) return 'Use 128 characters or fewer.';
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Include uppercase letters, lowercase letters and numbers.';
  }
  return null;
}

type FieldErrors = { current?: string; next?: string; confirm?: string };

/**
 * Password form shared by the self-service change, the super_admin reset and the emailed link. The first two take
 * the signed-in administrator's own current password; with an emailed link, `resetToken` takes its place.
 */
export function PasswordForm({
  endpoint,
  resetToken,
  idPrefix,
  newPasswordLabel,
  submitLabel,
  onSuccess,
  onCancel,
  onBusyChange
}: {
  endpoint: string;
  resetToken?: string;
  idPrefix: string;
  newPasswordLabel: string;
  submitLabel: string;
  onSuccess: () => void;
  onCancel?: () => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusyState] = useState(false);

  const setBusy = (value: boolean) => {
    setBusyState(value);
    onBusyChange?.(value);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const found: FieldErrors = {
      current: resetToken || current ? undefined : 'Enter your current password.',
      next: passwordProblem(next) ?? undefined,
      confirm: next === confirm ? undefined : 'The new passwords do not match.'
    };
    setErrors(found);
    if (found.current || found.next || found.confirm) return;

    setBusy(true);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ ...(resetToken ? { token: resetToken } : { currentPassword: current }), newPassword: next, confirmPassword: confirm })
      });
      const body = (await res.json().catch(() => null)) as { error?: { code?: string } } | null;
      if (!res.ok) {
        const message = apiErrorMessage(body, 'The password could not be changed.');
        if (body?.error?.code === 'CURRENT_PASSWORD_INCORRECT') setErrors({ current: message });
        else setFormError(message);
        return;
      }
      onSuccess();
    } catch {
      setFormError('Could not reach the administration API.');
    } finally {
      setBusy(false);
    }
  };

  const field = (
    key: keyof FieldErrors,
    label: string,
    value: string,
    onChange: (value: string) => void,
    autoComplete: string,
    hint?: string
  ) => {
    const id = `${idPrefix}-${key}`;
    const error = errors[key];
    return (
      <div>
        <label htmlFor={id} className="block text-xs font-medium text-admin-charcoal">
          {label}
        </label>
        <input
          id={id}
          type="password"
          autoComplete={autoComplete}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
            if (error) setErrors((previous) => ({ ...previous, [key]: undefined }));
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={error || hint ? `${id}-note` : undefined}
          className={inputClass}
        />
        {error || hint ? (
          <p id={`${id}-note`} className={`mt-1 text-xs ${error ? 'text-admin-wine' : 'text-admin-muted'}`}>
            {error ?? hint}
          </p>
        ) : null}
      </div>
    );
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {formError ? (
        <div role="alert" className="rounded-sm border border-admin-wine/30 bg-admin-wine/5 px-3 py-2.5 text-xs text-admin-wine">
          {formError}
        </div>
      ) : null}
      {resetToken ? null : field('current', 'Your current password', current, setCurrent, 'current-password')}
      {field('next', newPasswordLabel, next, setNext, 'new-password', 'At least 12 characters, with uppercase, lowercase and a number.')}
      {field('confirm', 'Confirm new password', confirm, setConfirm, 'new-password')}
      <div className="flex items-center justify-end gap-3 pt-2">
        {onCancel ? (
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="rounded-sm border border-admin-line px-4 py-2 text-xs font-medium text-admin-charcoal hover:bg-admin-linen disabled:opacity-50"
          >
            Cancel
          </button>
        ) : null}
        <button
          type="submit"
          disabled={busy}
          className="rounded-sm bg-admin-obsidian px-4 py-2 text-xs font-medium text-white hover:bg-admin-charcoal disabled:opacity-60"
        >
          {busy ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
