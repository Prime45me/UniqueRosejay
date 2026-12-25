import type { Metadata } from 'next';
import { ENQUIRY_TOPICS } from '@/lib/enquiries';
import { EnquiryForm } from '@/components/enquiry/EnquiryForm';
import { Container } from '@/components/ui/Container';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Kicker } from '@/components/ui/Typography';
import { pageMetadata } from '@/lib/seo';
import { CONTACT, SITE } from '@/lib/site';
import { storeGet } from '@/lib/store/api';
import { getLookbookItem } from '@/lib/store/collections';
import type { ProductDetail } from '@/lib/store/types';

export const metadata: Metadata = pageMetadata({
  title: 'Contact Us',
  description: `Send an enquiry to ${SITE.name} about clothing, bags, shoes, wigs, home appliances, Hotels or Apartments.`,
  path: '/contact'
});

type Search = Promise<{ area?: string | string[]; product?: string | string[]; item?: string | string[] }>;
const first = (value?: string | string[]) => (Array.isArray(value) ? value[0] : value);

/** Looks the product up, so the subject is always a real product name and never text from the URL. */
async function productName(slug?: string) {
  if (!slug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return undefined;
  try {
    return (await storeGet<ProductDetail>(`/products/${slug}`)).data.name;
  } catch {
    return undefined;
  }
}

export default async function ContactPage({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  const product = await productName(first(params.product));
  const piece = getLookbookItem(first(params.item));
  const subject = product ?? (piece ? (piece.source === 'style' ? `Something like: ${piece.name}` : piece.name) : undefined);
  const topic = subject ? ENQUIRY_TOPICS.store : ENQUIRY_TOPICS[first(params.area) as keyof typeof ENQUIRY_TOPICS];

  const channels = (
    [
      { icon: 'mail', label: 'Email', value: CONTACT.email, href: `mailto:${CONTACT.email}` },
      { icon: 'phone', label: 'Telephone', value: CONTACT.phone, href: `tel:${CONTACT.phone?.replace(/[^+\d]/g, '')}` },
      { icon: 'map-pin', label: 'Address', value: CONTACT.address }
    ] as { icon: IconName; label: string; value: string | null; href?: string }[]
  ).filter((channel) => channel.value);

  return (
    <Container className="py-12 lg:py-16">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <Kicker>Contact</Kicker>
          <h1 className="mt-2 text-4xl font-semibold leading-tight text-ink sm:text-5xl">Let&rsquo;s talk</h1>
          <p className="mt-4 max-w-md text-base leading-relaxed text-ink-muted">
            One team looks after enquiries for the Store, Hotels and Apartments. Tell us what you need and how to reach you.
          </p>

          <ul className="mt-8 divide-y divide-hairline border-y border-hairline">
            {(
              [
                { icon: 'bag', title: 'Store', text: 'Products, sizes, specifications and how to buy.' },
                { icon: 'bed', title: 'Hotels', text: 'Questions about URJ hospitality, stays and events.' },
                { icon: 'building', title: 'Apartments', text: 'General questions. All apartments are currently occupied.' }
              ] as { icon: IconName; title: string; text: string }[]
            ).map((item) => (
              <li key={item.title} className="flex items-start gap-4 py-4">
                <Icon name={item.icon} className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <div>
                  <p className="text-sm font-semibold text-ink">{item.title}</p>
                  <p className="mt-0.5 text-sm text-ink-muted">{item.text}</p>
                </div>
              </li>
            ))}
          </ul>

          {channels.length ? (
            <dl className="mt-8 space-y-4 text-sm">
              {channels.map((channel) => (
                <div key={channel.label} className="flex items-start gap-4">
                  <Icon name={channel.icon} className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                  <div>
                    <dt className="font-semibold text-ink">{channel.label}</dt>
                    <dd className="mt-0.5 text-ink-muted">{channel.href ? <a href={channel.href}>{channel.value}</a> : channel.value}</dd>
                  </div>
                </div>
              ))}
            </dl>
          ) : null}
        </div>

        <section aria-labelledby="contact-form-heading" className="rounded-sm border border-hairline bg-surface-elevated p-6 sm:p-8 lg:col-span-7">
          <h2 id="contact-form-heading" className="mb-6 text-2xl font-semibold text-ink">
            Send an enquiry
          </h2>
          <EnquiryForm area={topic} subject={subject ? `Store: ${subject}` : undefined} />
        </section>
      </div>
    </Container>
  );
}
