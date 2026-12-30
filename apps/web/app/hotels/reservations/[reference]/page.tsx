import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Kicker } from '@/components/ui/Typography';
import { countNights, formatStayDate, plural } from '@/lib/hotels/format';
import type { HotelReservation, ReservationStatus } from '@/lib/hotels/types';
import { apiGet, StoreApiError } from '@/lib/store/api';
import { formatDateTime } from '@/lib/store/format';

export const metadata: Metadata = { title: 'Reservation request — Hotels', robots: { index: false } };

const STATUS: Record<ReservationStatus, { label: string; heading: string; detail: string; icon: IconName; tone: string }> = {
  REQUESTED: {
    label: 'Awaiting review',
    heading: 'Request received',
    detail: 'This is not yet a confirmed booking. Availability has not been checked, no room is held and no payment has been taken.',
    icon: 'clock',
    tone: 'text-status-pending'
  },
  IN_REVIEW: {
    label: 'In review',
    heading: 'Your request is being reviewed',
    detail: 'URJ is looking at your request. It is not yet a confirmed booking, and no payment has been taken.',
    icon: 'clock',
    tone: 'text-status-pending'
  },
  CONFIRMED: {
    label: 'Confirmed by URJ',
    heading: 'Your stay is confirmed',
    detail: 'URJ has confirmed this stay. No payment has been taken on this website.',
    icon: 'check',
    tone: 'text-status-positive'
  },
  DECLINED: {
    label: 'Not accepted',
    heading: 'URJ could not accept this request',
    detail: 'No room is held for you. You are welcome to ask about other dates.',
    icon: 'info',
    tone: 'text-status-negative'
  },
  CANCELLED: {
    label: 'Cancelled',
    heading: 'This request was cancelled',
    detail: 'No room is held for you. Contact URJ if you did not expect this.',
    icon: 'info',
    tone: 'text-status-negative'
  }
};

export default async function ReservationPage({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  if (!/^URJ-HR-[A-Z0-9]{8}$/.test(reference)) notFound();

  let stay: HotelReservation;
  try {
    // Only the browser that made the request holds its access cookie.
    stay = (await apiGet<HotelReservation>(`/hotel-reservations/${reference}`, { forwardCookies: [`urj_stay_${reference}`] })).data;
  } catch (error) {
    if (error instanceof StoreApiError && error.status === 404) notFound();
    throw error;
  }

  const status = STATUS[stay.status];
  const open = stay.status === 'REQUESTED' || stay.status === 'IN_REVIEW';
  const rows: [string, string][] = [
    ['Hotel', stay.hotel.name],
    ['Accommodation', stay.roomType ?? 'No preference'],
    ['Check-in', formatStayDate(stay.checkIn)],
    ['Check-out', formatStayDate(stay.checkOut)],
    ['Length of stay', plural(countNights(stay.checkIn, stay.checkOut), 'night')],
    ['Guests', String(stay.guests)],
    ['Name', stay.contact.name],
    ['Email', stay.contact.email],
    ['Phone', stay.contact.phone]
  ];

  return (
    <Container className="py-12 lg:py-16">
      <div className="mx-auto max-w-3xl">
        <div className="text-center">
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full border border-hairline bg-surface-elevated">
            <Icon name={status.icon} className={`h-5 w-5 ${status.tone}`} />
          </span>
          <Kicker className="mt-5">Reservation request</Kicker>
          <h1 className="mt-2 text-4xl font-semibold text-ink sm:text-5xl">{status.heading}</h1>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-ink-muted">{status.detail}</p>
        </div>

        <dl className="mt-10 grid grid-cols-1 divide-y divide-hairline rounded-sm border border-hairline bg-surface-elevated sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="p-5">
            <dt className="text-caption uppercase tracking-wider text-ink-subtle">Reference</dt>
            <dd className="mt-1 whitespace-nowrap font-mono text-base font-medium text-ink">{stay.reference}</dd>
          </div>
          <div className="p-5">
            <dt className="text-caption uppercase tracking-wider text-ink-subtle">Status</dt>
            <dd className={`mt-1 text-sm font-semibold ${status.tone}`}>{status.label}</dd>
          </div>
          <div className="p-5">
            <dt className="text-caption uppercase tracking-wider text-ink-subtle">Sent</dt>
            <dd className="mt-1 text-sm text-ink">{formatDateTime(stay.createdAt)}</dd>
          </div>
        </dl>

        {open ? (
          <section aria-labelledby="next-heading" className="mt-6 rounded-sm border border-hairline bg-surface-elevated p-6 sm:p-8">
            <h2 id="next-heading" className="text-2xl font-semibold text-ink">
              What happens next
            </h2>
            <ol className="mt-4 space-y-3 text-sm leading-relaxed text-ink-muted">
              {[
                'URJ reviews your dates.',
                'URJ contacts you by email or phone about availability, the rate and the terms.',
                'Your stay is confirmed only when URJ tells you so.'
              ].map((step, index) => (
                <li key={step} className="flex gap-3">
                  <span className="font-mono text-xs leading-relaxed text-accent">{index + 1}</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        <section aria-labelledby="stay-heading" className="mt-6 rounded-sm border border-hairline bg-surface-elevated p-6 sm:p-8">
          <h2 id="stay-heading" className="text-2xl font-semibold text-ink">
            What you asked for
          </h2>
          <dl className="mt-3 divide-y divide-hairline text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-ink-muted">{label}</dt>
                <dd className="min-w-0 break-words text-right text-ink">{value}</dd>
              </div>
            ))}
          </dl>
          {stay.specialRequests ? (
            <div className="border-t border-hairline pt-3 text-sm">
              <h3 className="font-sans text-ink-muted">Additional requests</h3>
              <p className="mt-1 whitespace-pre-line break-words text-ink">{stay.specialRequests}</p>
            </div>
          ) : null}
        </section>

        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <ButtonLink href={stay.hotel.slug ? `/hotels/${stay.hotel.slug}` : '/hotels'}>Back to Hotels</ButtonLink>
          <ButtonLink href="/contact?area=hotels" variant="secondary">
            Contact URJ
          </ButtonLink>
        </div>
        <p className="mt-4 text-center text-caption text-ink-subtle">
          Please note your reference: no confirmation email is sent. This page opens only in this browser.
        </p>
      </div>
    </Container>
  );
}
