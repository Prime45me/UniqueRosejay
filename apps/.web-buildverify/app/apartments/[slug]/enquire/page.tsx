import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Container } from '@/components/ui/Container';
import { NoticePanel } from '@/components/ui/Notice';
import { Kicker } from '@/components/ui/Typography';
import { getDemoApartment } from '@/lib/content';

type EnquiryType = 'stay' | 'viewing' | 'general';
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ type?: string | string[] }> };

const TYPES: Record<EnquiryType, { title: string; intro: string }> = {
  stay: {
    title: 'Apartment stay enquiry',
    intro: 'A preview of the dates, arrangement, and resident details an enquiry flow could request.'
  },
  viewing: {
    title: 'Viewing enquiry',
    intro: 'A preview of the information someone might ask about a future property viewing.'
  },
  general: {
    title: 'Apartment question',
    intro: 'A preview of a property-specific question form.'
  }
};

const fieldClass = 'w-full rounded-sm border border-hairline bg-canvas px-3 py-2.5 text-sm text-ink disabled:cursor-not-allowed disabled:opacity-70';
const labelClass = 'mb-1 block text-xs font-medium text-ink';

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>{label}</label>
      {children}
    </div>
  );
}

export const metadata: Metadata = {
  title: 'Apartment enquiry preview — Apartments',
  robots: { index: false }
};

export default async function ApartmentEnquiryPage({ params, searchParams }: Props) {
  const [{ slug }, raw] = await Promise.all([params, searchParams]);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) notFound();
  const apartment = await getDemoApartment(slug);
  if (!apartment) notFound();

  const requested = Array.isArray(raw.type) ? raw.type[0] : raw.type;
  const type: EnquiryType =
    requested === 'viewing' || requested === 'general' || requested === 'stay' ? requested : 'general';

  return (
    <Container className="py-10 lg:py-14">
      <div className="mx-auto max-w-3xl">
        <Link href={`/apartments/${apartment.slug}`} className="text-xs font-medium text-ink-muted hover:text-ink">
          ← Back to {apartment.name}
        </Link>
        <Kicker className="mt-6">Apartments · Demonstration enquiry</Kicker>
        <h1 className="mt-2 text-4xl font-semibold text-ink sm:text-5xl">{TYPES[type].title}</h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted">
          {TYPES[type].intro} This sample property and its terms are not verified.
        </p>

        <NoticePanel title="This form cannot accept enquiries" className="mt-6">
          All fields are disabled. Nothing is sent, saved, or routed to URJ. Properties, availability, rates, contact
          routing, and resident policies must be confirmed before a real enquiry flow can be enabled.
        </NoticePanel>

        <form className="mt-6 rounded-sm border border-hairline bg-surface-elevated p-5 sm:p-8">
          <fieldset disabled className="space-y-5">
            <legend className="sr-only">Apartment enquiry form preview</legend>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field id="arrangement" label="Preferred arrangement">
                <select id="arrangement" className={fieldClass} defaultValue="">
                  <option value="">Choose an example</option>
                  <option>Short-term stay</option>
                  <option>Monthly serviced</option>
                  <option>Long-term lease</option>
                  <option>Flexible arrangement</option>
                </select>
              </Field>
              <Field id="occupants" label="Number of occupants">
                <input id="occupants" type="number" min="1" className={fieldClass} />
              </Field>
              <Field id="move-in" label="Preferred move-in date">
                <input id="move-in" type="date" className={fieldClass} />
              </Field>
              <Field id="duration" label="Expected duration">
                <input id="duration" className={fieldClass} placeholder="To be discussed" />
              </Field>
              <Field id="name" label="Full name">
                <input id="name" autoComplete="name" className={fieldClass} />
              </Field>
              <Field id="email" label="Email address">
                <input id="email" type="email" autoComplete="email" className={fieldClass} />
              </Field>
              <div className="sm:col-span-2">
                <Field id="phone" label="Telephone (optional)">
                  <input id="phone" type="tel" autoComplete="tel" className={fieldClass} />
                </Field>
              </div>
              <div className="sm:col-span-2">
                <Field id="message" label="Questions or additional details">
                  <textarea id="message" rows={4} className={fieldClass} />
                </Field>
              </div>
            </div>
            <button
              type="submit"
              disabled
              className="min-h-[44px] rounded-sm bg-ink px-6 text-xs font-semibold tracking-wide text-canvas disabled:cursor-not-allowed disabled:opacity-50"
            >
              Send enquiry
            </button>
          </fieldset>
        </form>
      </div>
    </Container>
  );
}
