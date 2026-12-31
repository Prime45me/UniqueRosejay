'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { buttonClasses } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { formatMoney } from '@/lib/store/format';
import { openPaymentPage } from '@/lib/store/pay';
import type { Money, OrderDetail } from '@/lib/store/types';

/** Times the page asks again by itself while a payment is being confirmed, such as a mobile money prompt. */
const AUTO_CHECKS = 10;

/** Shown on an order that is waiting for payment. */
export function PaymentPanel({ reference, total, payment }: { reference: string; total: Money; payment: OrderDetail['payment'] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const checks = useRef(0);
  const { inProgress, failed, underReview, canPay, isTest, holdMinutes } = payment;

  useEffect(() => {
    if (!inProgress) return;
    const timer = setInterval(() => {
      checks.current += 1;
      if (checks.current > AUTO_CHECKS) clearInterval(timer);
      else router.refresh();
    }, 5000);
    return () => clearInterval(timer);
  }, [inProgress, router]);

  // Going back from Paystack can restore this page as it was left, with the button still busy.
  useEffect(() => {
    const restore = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setBusy(false);
      router.refresh();
    };
    window.addEventListener('pageshow', restore);
    return () => window.removeEventListener('pageshow', restore);
  }, [router]);

  const pay = async () => {
    setBusy(true);
    setError(null);
    const problem = await openPaymentPage(reference);
    if (!problem) return;
    setError(problem);
    setBusy(false);
    router.refresh();
  };

  const [title, text] = underReview
    ? ['We are checking your payment', 'Please do not pay again. URJ will contact you about this order.']
    : inProgress
      ? ['Waiting for your payment to be confirmed', 'If your phone shows a mobile money prompt, approve it. This page updates by itself.']
      : failed
        ? ['The payment did not go through', 'No payment was recorded for this order. You can try again or use another payment method.']
        : ['Complete your payment', `Your order is saved, and your items are held for about ${holdMinutes >= 120 ? `${Math.round(holdMinutes / 60)} hours` : `${holdMinutes} minutes`}.`];

  return (
    <section aria-labelledby="payment-heading" className="mt-10 rounded-sm border border-ink bg-surface-elevated p-6 sm:p-8">
      <div role="status">
        <h2 id="payment-heading" className="text-2xl font-semibold text-ink">
          {title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">{text}</p>
      </div>
      {!underReview ? (
        <div className="mt-5 flex flex-wrap gap-3">
          {canPay && !inProgress ? (
            <button type="button" onClick={() => void pay()} disabled={busy} className={buttonClasses('primary', 'disabled:cursor-not-allowed disabled:opacity-40')}>
              {busy ? 'Opening payment page…' : `Pay ${formatMoney(total)}`}
            </button>
          ) : null}
          <button type="button" onClick={() => router.refresh()} className={buttonClasses('secondary')}>
            Check again
          </button>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="mt-4 flex items-start gap-1.5 text-xs text-status-negative">
          <Icon name="alert" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      ) : null}
      <p className="mt-4 text-caption text-ink-subtle">
        You pay on Paystack&rsquo;s secure page. URJ never sees your card or mobile money PIN.
        {isTest ? ' Test mode: no real money is taken.' : ''}
      </p>
    </section>
  );
}
