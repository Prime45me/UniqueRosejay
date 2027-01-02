import type { IconName } from '@/components/ui/Icon';
import { FRONTEND_ONLY } from '@/lib/deployment';
import { CONTACT, type ContactDetails } from '@/lib/site';
import { API_ORIGIN } from '@/lib/store/api';

export interface SiteDetails {
  contact: ContactDetails;
  /** True while at least one apartment is listed and takes reservation requests. */
  apartmentRequestsOpen: boolean;
  /** True while the Store takes payment at checkout. */
  onlinePaymentOpen: boolean;
  /** True while emails to customers and guests are sent through Resend. */
  orderEmailsOpen: boolean;
}

/**
 * Details from the admin Settings page, for Server Components. Kept for a minute so that ordinary pages stay
 * static; without the API, or while it cannot be reached, nothing is shown that URJ has not confirmed.
 */
export async function getSiteDetails(): Promise<SiteDetails> {
  const fallback = { contact: CONTACT, apartmentRequestsOpen: false, onlinePaymentOpen: false, orderEmailsOpen: false };
  if (FRONTEND_ONLY) return fallback;
  try {
    const response = await fetch(`${API_ORIGIN}/api/site`, { next: { revalidate: 60 }, signal: AbortSignal.timeout(3000) });
    return response.ok ? ((await response.json()) as { data: SiteDetails }).data : fallback;
  } catch {
    return fallback;
  }
}

/** The channels that have a value, in the order they are shown. */
export function contactChannels({ email, phone, whatsapp, address }: ContactDetails) {
  const channels: { icon: IconName; label: string; value: string | null; href?: string }[] = [
    { icon: 'mail', label: 'Email', value: email, href: `mailto:${email}` },
    { icon: 'phone', label: 'Telephone', value: phone, href: `tel:${phone?.replace(/[^+\d]/g, '')}` },
    { icon: 'phone', label: 'WhatsApp', value: whatsapp, href: `https://wa.me/${whatsapp?.replace(/\D/g, '')}` },
    { icon: 'map-pin', label: 'Address', value: address }
  ];
  return channels.filter((channel) => channel.value);
}
