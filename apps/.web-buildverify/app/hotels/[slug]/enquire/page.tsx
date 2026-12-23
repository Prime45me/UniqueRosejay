import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Container } from '@/components/ui/Container';
import { NoticePanel } from '@/components/ui/Notice';
import { Kicker } from '@/components/ui/Typography';
import { Select } from '@/components/ui/Select';
import { getDemoHotels } from '@/lib/content';

type EnquiryType = 'stay' | 'general' | 'dining' | 'event' | 'wedding' | 'package';
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ type?: string | string[] }> };

const TYPES: Record<EnquiryType, { title: string; intro: string }> = {
  stay: { title: 'Stay enquiry', intro: 'Share your preferred dates, room type and party size.' },
  general: { title: 'General hotel enquiry', intro: 'Tell the hotel team what information you are looking for.' },
  dining: { title: 'Dining enquiry', intro: 'Share the venue, date, party size and any dietary notes.' },
  event: { title: 'Meeting or event enquiry', intro: 'Outline the event type, preferred date, attendance and venue requirements.' },
  wedding: { title: 'Wedding enquiry', intro: 'Share the celebration date, guest estimate and the spaces you are considering.' },
  package: { title: 'Offer or package enquiry', intro: 'Tell the hotel which experience and dates you would like to ask about.' }
};

const fieldClass = 'w-full rounded-sm border border-hairline bg-canvas px-3 py-2.5 text-sm text-ink disabled:opacity-70';
const labelClass = 'mb-1 block text-xs font-medium text-ink';

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return <div><label htmlFor={id} className={labelClass}>{label}</label>{children}</div>;
}

function EnquiryFields({ type }: { type: EnquiryType }) {
  return (
    <>
      {type === 'stay' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="arrival" label="Preferred check-in"><input id="arrival" type="date" className={fieldClass} /></Field>
          <Field id="departure" label="Preferred check-out"><input id="departure" type="date" className={fieldClass} /></Field>
          <Field id="guests" label="Guests"><input id="guests" type="number" min="1" className={fieldClass} /></Field>
          <Field id="rooms" label="Rooms"><input id="rooms" type="number" min="1" className={fieldClass} /></Field>
          <div className="sm:col-span-2"><Field id="room-type" label="Room or suite preference"><input id="room-type" className={fieldClass} placeholder="Optional" /></Field></div>
        </div>
      ) : null}
      {type === 'dining' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="venue" label="Venue preference"><input id="venue" className={fieldClass} placeholder="Venue name or type" /></Field>
          <Field id="dining-guests" label="Party size"><input id="dining-guests" type="number" min="1" className={fieldClass} /></Field>
          <Field id="dining-date" label="Preferred date"><input id="dining-date" type="date" className={fieldClass} /></Field>
          <Field id="dining-time" label="Preferred time"><input id="dining-time" type="time" className={fieldClass} /></Field>
          <div className="sm:col-span-2"><Field id="dietary" label="Dietary requirements"><textarea id="dietary" rows={2} className={fieldClass} /></Field></div>
        </div>
      ) : null}
      {type === 'event' || type === 'wedding' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="event-type" label="Event type">
            <Select id="event-type" defaultValue={type === 'wedding' ? 'Wedding' : ''}>
              <option value="">Choose an event type</option>
              <option>Meeting</option><option>Conference</option><option>Wedding</option><option>Private celebration</option><option>Other</option>
            </Select>
          </Field>
          <Field id="event-date" label="Preferred date"><input id="event-date" type="date" className={fieldClass} /></Field>
          <Field id="attendance" label="Estimated attendance"><input id="attendance" type="number" min="1" className={fieldClass} /></Field>
          <Field id="layout" label="Preferred layout"><input id="layout" className={fieldClass} placeholder="e.g. theatre, banquet, boardroom" /></Field>
          <div className="sm:col-span-2"><Field id="requirements" label="Venue, catering or equipment requirements"><textarea id="requirements" rows={3} className={fieldClass} /></Field></div>
        </div>
      ) : null}
      {type === 'package' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="offer" label="Offer or package"><input id="offer" className={fieldClass} /></Field>
          <Field id="package-dates" label="Preferred dates"><input id="package-dates" className={fieldClass} placeholder="Dates to be discussed" /></Field>
          <div className="sm:col-span-2"><Field id="package-notes" label="Questions or requirements"><textarea id="package-notes" rows={3} className={fieldClass} /></Field></div>
        </div>
      ) : null}
      {type === 'general' ? <Field id="question" label="Your question"><textarea id="question" rows={4} className={fieldClass} /></Field> : null}
      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field id="name" label="Full name"><input id="name" autoComplete="name" className={fieldClass} /></Field>
        <Field id="email" label="Email address"><input id="email" type="email" autoComplete="email" className={fieldClass} /></Field>
        <div className="sm:col-span-2"><Field id="phone" label="Telephone (optional)"><input id="phone" type="tel" autoComplete="tel" className={fieldClass} /></Field></div>
        <div className="sm:col-span-2"><Field id="message" label="Additional details"><textarea id="message" rows={3} className={fieldClass} /></Field></div>
      </div>
    </>
  );
}

export const metadata: Metadata = {
  title: 'Hotel enquiry — Hotels',
  robots: { index: false }
};

export default async function HotelEnquiryPage({ params, searchParams }: Props) {
  const [{ slug }, raw] = await Promise.all([params, searchParams]);
  const requested = Array.isArray(raw.type) ? raw.type[0] : raw.type;
  const type = (Object.keys(TYPES) as EnquiryType[]).includes(requested as EnquiryType) ? (requested as EnquiryType) : 'general';
  const hotel = (await getDemoHotels()).find((item) => item.slug === slug);
  if (!hotel) notFound();

  return (
    <Container className="py-10 lg:py-14">
      <div className="mx-auto max-w-3xl">
        <Link href={`/hotels/${hotel.slug}`} className="text-xs font-medium text-ink-muted hover:text-ink">← Back to {hotel.name}</Link>
        <Kicker className="mt-6">Hotels · Demonstration enquiry</Kicker>
        <h1 className="mt-2 text-4xl font-semibold text-ink sm:text-5xl">{TYPES[type].title}</h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted">{TYPES[type].intro} The property and its services are sample content only.</p>

        <NoticePanel title="This form is not accepting enquiries" className="mt-6">
          It is a preview of the requested enquiry journey. No information is submitted, stored or sent to a hotel. URJ must verify its properties, contact routing and review process before enabling this form.
        </NoticePanel>

        <form className="mt-6 rounded-sm border border-hairline bg-surface-elevated p-5 sm:p-8">
          <fieldset disabled className="space-y-5">
            <legend className="sr-only">Hotel enquiry preview</legend>
            <EnquiryFields type={type} />
            <button type="submit" className="min-h-[44px] rounded-sm bg-ink px-6 text-xs font-semibold tracking-wide text-canvas disabled:cursor-not-allowed disabled:opacity-50">
              Send enquiry
            </button>
          </fieldset>
        </form>
      </div>
    </Container>
  );
}
