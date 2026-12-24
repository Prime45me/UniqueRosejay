'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { buttonClasses } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Select } from '@/components/ui/Select';
import { EMAILJS, FRONTEND_ONLY } from '@/lib/deployment';
import { sendEnquiryEmail } from '@/lib/emailjs';
import { CONTACT } from '@/lib/site';
import type { ApiErrorBody } from '@/lib/store/types';

/** Values are the API's categories; labels are what visitors read. */
export const ENQUIRY_AREAS = [
  { value: 'General inquiry', label: 'General enquiry' },
  { value: 'Store', label: 'Store' },
  { value: 'Hotels', label: 'Hotels' },
  { value: 'Apartments', label: 'Apartments' }
] as const;
export type EnquiryArea = (typeof ENQUIRY_AREAS)[number]['value'];

const MAX_MESSAGE = 4000;
const fieldClass =
  'w-full rounded-sm border border-hairline bg-canvas px-3 py-2.5 text-sm text-ink placeholder:text-ink-subtle disabled:cursor-not-allowed disabled:opacity-70';
const labelClass = 'mb-1 block text-xs font-medium text-ink';

interface EnquiryFormProps {
  area?: EnquiryArea;
  /** What the enquiry is about (a product or showcase); recorded as the first line of the message. */
  subject?: string;
  messagePlaceholder?: string;
}

/** Replaces the form while the website has neither the API nor EmailJS, so nobody believes a message was sent. */
function EnquiriesClosed({ subject }: { subject?: string }) {
  const direct = CONTACT.phone || CONTACT.email;
  return (
    <div className="py-4">
      {subject ? (
        <p className="mb-5 border-l-2 border-accent bg-surface px-4 py-3 text-sm text-ink-muted">
          Regarding <span className="font-semibold text-ink">{subject}</span>
        </p>
      ) : null}
      <p className="font-display text-2xl font-semibold text-ink">Online enquiries open soon</p>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-muted">
        Messages cannot be sent from this page yet.{direct ? ' Please reach the URJ team directly:' : ' Please check back shortly.'}
      </p>
      {CONTACT.phone ? (
        <a href={`tel:${CONTACT.phone.replace(/[^+\d]/g, '')}`} className={buttonClasses('primary', 'mr-3 mt-5')}>
          {CONTACT.phone}
        </a>
      ) : null}
      {CONTACT.email ? (
        <a href={`mailto:${CONTACT.email}`} className={buttonClasses('secondary', 'mt-5')}>
          {CONTACT.email}
        </a>
      ) : null}
    </div>
  );
}

export function EnquiryForm(props: EnquiryFormProps) {
  return FRONTEND_ONLY && !EMAILJS ? <EnquiriesClosed subject={props.subject} /> : <LiveEnquiryForm {...props} />;
}

/**
 * The one enquiry form used across the site. With the API, enquiries are stored for the URJ team to
 * read in the admin workspace and the visitor gets a reference. Without it, EmailJS sends them to the
 * URJ mailbox and there is no reference.
 */
function LiveEnquiryForm({
  area = 'General inquiry',
  subject,
  messagePlaceholder = 'How can we help?'
}: EnquiryFormProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [reference, setReference] = useState('');
  const [emailed, setEmailed] = useState(false);
  const confirmation = useRef<HTMLDivElement>(null);
  const prefix = subject ? `Regarding: ${subject}\n\n` : '';

  useEffect(() => {
    if (reference || emailed) confirmation.current?.focus();
  }, [reference, emailed]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? '').trim();
    if (text('message').length < 10) {
      setError('Please add a little more detail to your message (at least 10 characters).');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      if (EMAILJS) {
        // The API refuses submissions that fill the honeypot; here the browser has to.
        const status = text('website')
          ? 400
          : await sendEnquiryEmail({
              name: text('name'),
              email: text('email'),
              phone: text('phone') || 'Not given',
              category: text('category') || area,
              message: `${prefix}${text('message')}`
            });
        if (status === 200) setEmailed(true);
        else setError('Your enquiry could not be sent. Please try again in a moment.');
        return;
      }
      const response = await fetch('/api/store/enquiries', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          name: text('name'),
          email: text('email'),
          phone: text('phone') || undefined,
          category: text('category') || area,
          message: `${prefix}${text('message')}`,
          website: text('website')
        })
      });
      const body = (await response.json().catch(() => null)) as ({ data?: { reference: string } } & Partial<ApiErrorBody>) | null;
      if (!response.ok || !body?.data) {
        const details = body?.error?.details as { message?: string }[] | undefined;
        setError(
          response.status === 429
            ? 'Several enquiries have been sent recently. Please wait a few minutes and try again.'
            : response.status === 400
              ? (details?.[0]?.message ?? 'Please check the details you entered and try again.')
              : 'Your enquiry could not be sent. Please try again in a moment.'
        );
        return;
      }
      setReference(body.data.reference);
    } catch {
      setError('We could not connect, so your enquiry was not sent. Please check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (reference || emailed) {
    return (
      <div ref={confirmation} tabIndex={-1} role="status" className="py-6 text-center focus:outline-none">
        <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full border border-hairline bg-canvas">
          <Icon name="check" className="h-5 w-5 text-status-positive" />
        </span>
        <p className="mt-5 font-display text-3xl font-semibold text-ink">Thank you</p>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ink-muted">
          {emailed
            ? 'Your enquiry has been sent to the URJ team, who will reply using the details you gave.'
            : 'Your enquiry has reached the URJ team. Please note your reference, as a confirmation email is not sent.'}
        </p>
        {reference ? <p className="mt-5 font-mono text-lg font-medium text-ink">{reference}</p> : null}
        <button
          type="button"
          onClick={() => {
            setReference('');
            setEmailed(false);
          }}
          className={buttonClasses('secondary', 'mt-7')}
        >
          Send another enquiry
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} aria-label="Enquiry form">
      <fieldset disabled={submitting} className="space-y-4">
        <legend className="sr-only">Your enquiry</legend>
        {subject ? (
          <p className="border-l-2 border-accent bg-surface px-4 py-3 text-sm text-ink-muted">
            Regarding <span className="font-semibold text-ink">{subject}</span>
            <input type="hidden" name="category" value={area} />
          </p>
        ) : null}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="enquiry-name" className={labelClass}>
              Full name
            </label>
            <input id="enquiry-name" name="name" type="text" required maxLength={160} autoComplete="name" className={fieldClass} />
          </div>
          <div>
            <label htmlFor="enquiry-email" className={labelClass}>
              Email address
            </label>
            <input id="enquiry-email" name="email" type="email" required maxLength={254} autoComplete="email" className={fieldClass} />
          </div>
        </div>
        <div className={subject ? '' : 'grid grid-cols-1 gap-4 sm:grid-cols-2'}>
          <div>
            <label htmlFor="enquiry-phone" className={labelClass}>
              Phone number <span className="font-normal text-ink-muted">(optional)</span>
            </label>
            <input
              id="enquiry-phone"
              name="phone"
              type="tel"
              maxLength={40}
              pattern="[+\(\)0-9\s.\-]*"
              title="Use digits, spaces and + ( ) - only"
              autoComplete="tel"
              className={fieldClass}
            />
          </div>
          {subject ? null : (
            <div>
              <label htmlFor="enquiry-area" className={labelClass}>
                What is it about?
              </label>
              <Select id="enquiry-area" name="category" defaultValue={area}>
                {ENQUIRY_AREAS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>
        <div>
          <label htmlFor="enquiry-message" className={labelClass}>
            Message
          </label>
          <textarea
            id="enquiry-message"
            name="message"
            rows={6}
            required
            minLength={10}
            maxLength={MAX_MESSAGE - prefix.length}
            placeholder={messagePlaceholder}
            className={fieldClass}
          />
        </div>
        {/* Honeypot: hidden from people and assistive technology; submissions that fill it are refused. */}
        <div className="hidden" aria-hidden="true">
          <label htmlFor="enquiry-website">Website</label>
          <input id="enquiry-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
        </div>
        {error ? (
          <p role="alert" className="flex items-start gap-2 text-sm text-status-negative">
            <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </p>
        ) : null}
        <div className="flex flex-col gap-4 pt-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-sm text-xs leading-relaxed text-ink-muted">
            We use these details to deal with your enquiry. See our{' '}
            <Link href="/privacy-policy" className="underline underline-offset-2 hover:text-ink">
              privacy policy
            </Link>
            .
          </p>
          <button type="submit" className={buttonClasses('primary', 'disabled:cursor-not-allowed disabled:opacity-50')}>
            {submitting ? 'Sending…' : 'Send enquiry'}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
