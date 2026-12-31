'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { buttonClasses } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { NumberStepper } from '@/components/ui/NumberStepper';
import { Select } from '@/components/ui/Select';
import { DIVISIONS } from '@/lib/stays/division';
import { countNights, formatStayDate, plural } from '@/lib/stays/format';
import type { StayDivision } from '@/lib/stays/types';
import type { ApiErrorBody } from '@/lib/store/types';

const FIELDS = ['roomTypeId', 'checkIn', 'checkOut', 'guests', 'name', 'email', 'phone', 'specialRequests'] as const;
type FieldName = (typeof FIELDS)[number];
type Values = Record<FieldName, string>;
type Errors = Partial<Record<FieldName, string>>;

const inputClass =
  'w-full min-h-[44px] rounded-sm border border-hairline bg-canvas px-3 py-2.5 text-sm text-ink placeholder:text-ink-subtle aria-[invalid=true]:border-status-negative';

const nextDay = (date: string) => {
  const time = Date.parse(date);
  return Number.isNaN(time) ? '' : new Date(time + 86_400_000).toISOString().slice(0, 10);
};

function Section({ step, title, children }: { step: string; title: string; children: ReactNode }) {
  return (
    <section className="rounded-sm border border-hairline bg-surface-elevated p-6 sm:p-8" aria-labelledby={`stay-step-${step}`}>
      <div className="flex items-center gap-3">
        <span className="font-mono text-xs text-accent">{step}</span>
        <h2 id={`stay-step-${step}`} className="text-2xl font-semibold text-ink">
          {title}
        </h2>
      </div>
      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function Field({ name, label, error, hint, wide, children }: { name: FieldName; label: string; error?: string; hint?: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`min-w-0 ${wide ? 'sm:col-span-2' : ''}`}>
      <label htmlFor={`stay-${name}`} className="mb-1 block text-xs font-medium text-ink">
        {label}
      </label>
      {children}
      {error || hint ? (
        <p id={`stay-${name}-help`} className={`mt-1 ${error ? 'text-xs text-status-negative' : 'text-caption text-ink-subtle'}`}>
          {error ?? hint}
        </p>
      ) : null}
    </div>
  );
}

interface RoomOption {
  id: string;
  name: string;
  maxGuests: number | null;
}

/**
 * Asks URJ for a stay in a hotel or an apartment. The API repeats every check here. `today` comes from the
 * server so that both agree on the earliest check-in date.
 */
export function ReservationForm({
  division,
  listing,
  rooms = [],
  initialRoom = '',
  today
}: {
  division: StayDivision;
  /** `maxGuests` is null while URJ has not confirmed the capacity. */
  listing: { slug: string; name: string; maxGuests?: number | null };
  /** Accommodation categories of a hotel. An apartment is asked for as a whole. */
  rooms?: RoomOption[];
  initialRoom?: string;
  today: string;
}) {
  const { label: listingLabel, basePath, api, slugField, held } = DIVISIONS[division];
  const router = useRouter();
  const [values, setValues] = useState<Values>({
    roomTypeId: initialRoom,
    checkIn: '',
    checkOut: '',
    guests: '',
    name: '',
    email: '',
    phone: '',
    specialRequests: ''
  });
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  /** Set at once, unlike state, so a double click cannot submit twice. */
  const sending = useRef(false);
  const trap = useRef<HTMLInputElement>(null);
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const room = rooms.find((option) => option.id === values.roomTypeId);
  /** What limits the number of guests, once URJ has confirmed a capacity. */
  const capacity = room ?? listing;
  const nights = values.checkIn && values.checkOut ? countNights(values.checkIn, values.checkOut) : 0;

  const change = (name: FieldName, value: string) => {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined, ...(name === 'checkIn' ? { checkOut: undefined } : {}) }));
  };

  const field = (name: FieldName, hint = false) => ({
    id: `stay-${name}`,
    value: values[name],
    'aria-invalid': errors[name] ? (true as const) : undefined,
    'aria-describedby': errors[name] || hint ? `stay-${name}-help` : undefined
  });

  const control = (name: FieldName, hint = false) => ({
    ...field(name, hint),
    onChange: (event: { target: { value: string } }) => change(name, event.target.value)
  });

  const validate = (): Errors => {
    const found: Errors = {};
    const guests = Number(values.guests);
    if (!values.checkIn) found.checkIn = 'Choose a check-in date.';
    else if (values.checkIn < today) found.checkIn = 'Check-in cannot be in the past.';
    if (!values.checkOut) found.checkOut = 'Choose a check-out date.';
    else if (values.checkIn && nights < 1) found.checkOut = 'Check-out must be after check-in.';
    if (!Number.isInteger(guests) || guests < 1) found.guests = 'Enter the number of guests.';
    else if (capacity.maxGuests && guests > capacity.maxGuests) found.guests = `${capacity.name} takes up to ${plural(capacity.maxGuests, 'guest')}.`;
    if (!values.name.trim()) found.name = 'Enter your full name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) found.email = 'Enter a valid email address.';
    if (!/^(?=(?:\D*\d){5})[+()\d\s.-]{5,40}$/.test(values.phone.trim())) found.phone = 'Enter a phone number using digits, spaces and + ( ) -.';
    return found;
  };

  const showErrors = (found: Errors) => {
    setErrors(found);
    const first = FIELDS.find((name) => found[name]);
    if (first) document.getElementById(`stay-${first}`)?.focus();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending.current) return;
    const found = validate();
    showErrors(found);
    if (Object.keys(found).length) {
      setMessage('Please correct the highlighted fields.');
      return;
    }
    sending.current = true;
    setState('sending');
    setMessage('');
    try {
      const response = await fetch(`/api${api}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey,
          [slugField]: listing.slug,
          roomTypeId: values.roomTypeId || undefined,
          checkIn: values.checkIn,
          checkOut: values.checkOut,
          guests: Number(values.guests),
          contact: { name: values.name.trim(), email: values.email.trim(), phone: values.phone.trim() },
          specialRequests: values.specialRequests || undefined,
          website: trap.current?.value ?? ''
        })
      });
      const json = (await response.json().catch(() => null)) as ({ data?: { reference: string } } & Partial<ApiErrorBody>) | null;
      // A server error, or an answer that is not ours, does not say whether the request was recorded.
      if (response.status >= 500 || (response.ok && !json?.data)) throw new Error('No clear answer');
      if (json?.data) {
        setState('sent');
        router.push(`${basePath}/reservations/${json.data.reference}`);
        return;
      }
      sending.current = false;
      setState('idle');
      if (response.status === 400) {
        const details = Array.isArray(json?.error?.details) ? (json.error.details as { path?: string; message?: string }[]) : [];
        const fromServer: Errors = {};
        for (const { path, message: text } of details) {
          const name = FIELDS.find((field) => field === path?.split('.').pop());
          if (name) fromServer[name] = text ?? 'Check this field.';
        }
        showErrors(fromServer);
        setMessage(Object.keys(fromServer).length ? 'Please correct the highlighted fields.' : (json?.error?.message ?? 'Please check your details.'));
        return;
      }
      setMessage(
        response.status === 429
          ? 'Too many attempts. Please wait a few minutes and try again.'
          : (json?.error?.message ?? 'We could not send your request. Please try again.')
      );
    } catch {
      // Sending again uses the same key, so the API returns the first request instead of creating another.
      sending.current = false;
      setState('idle');
      setMessage('We could not confirm that your request arrived. Please send it again; it will not create a second one.');
    }
  };

  if (state === 'sent') {
    return (
      <div role="status" className="mt-10 rounded-sm border border-hairline bg-surface-elevated px-6 py-16 text-center">
        <Icon name="check" className="mx-auto h-7 w-7 text-status-positive" />
        <p className="mt-4 font-display text-2xl font-semibold text-ink">Reservation request received</p>
        <p className="mt-2 text-sm text-ink-muted">Opening your request…</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="mt-10 grid grid-cols-1 items-start gap-8 lg:grid-cols-12" aria-label="Reservation request">
      <div className="min-w-0 space-y-6 lg:col-span-7">
        <Section step="01" title="Your stay">
          {rooms.length ? (
            <Field name="roomTypeId" label="Accommodation" error={errors.roomTypeId} wide>
              <Select {...control('roomTypeId')}>
                <option value="">No preference</option>
                {rooms.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                    {option.maxGuests ? ` (up to ${plural(option.maxGuests, 'guest')})` : ''}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          <Field name="checkIn" label="Check-in" error={errors.checkIn}>
            <input type="date" required min={today} className={inputClass} {...control('checkIn')} />
          </Field>
          <Field name="checkOut" label="Check-out" error={errors.checkOut}>
            <input type="date" required min={nextDay(values.checkIn || today)} className={inputClass} {...control('checkOut')} />
          </Field>
          <Field name="guests" label="Number of guests" error={errors.guests}>
            <NumberStepper required unit="guests" min={1} max={capacity.maxGuests ?? 50} onValueChange={(value) => change('guests', value)} {...field('guests')} />
          </Field>
        </Section>

        <Section step="02" title="Your details">
          <Field name="name" label="Full name" error={errors.name} wide>
            <input required maxLength={160} autoComplete="name" className={inputClass} {...control('name')} />
          </Field>
          <Field name="email" label="Email" error={errors.email} hint="URJ will reply here about your request.">
            <input type="email" required maxLength={254} autoComplete="email" className={inputClass} {...control('email', true)} />
          </Field>
          <Field name="phone" label="Phone" error={errors.phone}>
            <input type="tel" required maxLength={40} autoComplete="tel" className={inputClass} {...control('phone')} />
          </Field>
        </Section>

        <Section step="03" title="Additional requests (optional)">
          <Field name="specialRequests" label="Anything URJ should know?" error={errors.specialRequests} wide>
            <textarea rows={4} maxLength={2000} className={inputClass} {...control('specialRequests')} />
          </Field>
          {/* Hidden from people and assistive technology; submissions that fill it are refused. */}
          <div className="hidden" aria-hidden="true">
            <label htmlFor="stay-website">Website</label>
            <input id="stay-website" ref={trap} type="text" tabIndex={-1} autoComplete="off" />
          </div>
        </Section>
      </div>

      <aside className="min-w-0 rounded-sm border border-hairline bg-surface-elevated p-6 sm:p-8 lg:sticky lg:top-24 lg:col-span-5" aria-labelledby="stay-summary">
        <h2 id="stay-summary" className="text-2xl font-semibold text-ink">
          Your request
        </h2>
        <dl className="mt-4 divide-y divide-hairline border-y border-hairline text-sm">
          {[
            [listingLabel, listing.name],
            ...(rooms.length ? [['Accommodation', room?.name ?? 'No preference']] : []),
            ['Check-in', values.checkIn ? formatStayDate(values.checkIn) : '—'],
            ['Check-out', values.checkOut ? formatStayDate(values.checkOut) : '—'],
            ['Length of stay', nights > 0 ? plural(nights, 'night') : '—'],
            ['Rate and terms', 'Given by URJ in reply']
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-2.5">
              <dt className="shrink-0 text-ink-muted">{label}</dt>
              <dd className="min-w-0 break-words text-right text-ink">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-5 flex items-start gap-2.5 rounded-sm bg-surface p-3.5 text-xs leading-relaxed text-ink-muted">
          <Icon name="info" className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <p>
            This sends a <strong className="text-ink">reservation request</strong>, not a booking. Availability has not been checked, no{' '}
            {held} is held and no payment is taken. Your stay is confirmed only when URJ tells you so.
          </p>
        </div>
        {message ? (
          <p role="alert" className="mt-4 flex items-start gap-1.5 text-xs text-status-negative">
            <Icon name="alert" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {message}
          </p>
        ) : null}
        <button type="submit" disabled={state === 'sending'} className={buttonClasses('primary', 'mt-5 w-full disabled:cursor-not-allowed disabled:opacity-40')}>
          {state === 'sending' ? 'Sending request…' : 'Send reservation request'}
        </button>
        <p className="mt-3 text-xs leading-relaxed text-ink-muted">
          Your details are used to answer this request. See the{' '}
          <Link href="/privacy-policy" className="underline underline-offset-2 hover:text-ink">
            privacy policy
          </Link>
          .
        </p>
      </aside>
    </form>
  );
}
