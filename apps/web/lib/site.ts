/**
 * Site-wide configuration.
 *
 * Only client-confirmed facts appear here (see docs/ASSUMPTIONS.md). Anything the business has not
 * supplied stays null and is left out of the pages; see docs/CLIENT_REQUIREMENTS.md for the open items.
 */

export const SITE = {
  name: 'Unique RoseJay Enterprises',
  shortName: 'Unique RoseJay',
  abbreviation: 'URJ',
  tagline: 'Shop. Hotels. Apartments.',
  description:
    'Unique RoseJay Enterprises (URJ) brings together a Store for fashion, beauty and home appliances, Hotels, and Apartments.'
} as const;

/** Public website origin (e.g. https://www.example.com), used for canonical links and the sitemap. */
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, '') || undefined;

/**
 * Display locale for money, dates and country names. The business has not confirmed launch markets
 * or a presentation locale, so this is neutral English ("en") rather than a country variant: it
 * formats each price in its own ISO currency without regional prefixes (e.g. "$245.00" for USD,
 * "£245.00" for GBP, "CA$245.00" for CAD). Override with NEXT_PUBLIC_DISPLAY_LOCALE once decided.
 */
export const DISPLAY_LOCALE = process.env.NEXT_PUBLIC_DISPLAY_LOCALE || 'en';

/** Currency suggested for new products until the one chosen in Settings has loaded. Every product keeps its own currency; nothing is converted. */
export const PRIMARY_CURRENCY = 'GHS';

/** Cedi amounts are written the way Ghana writes them (GH₵245.00); other currencies follow the given locale. */
export const moneyLocale = (currency: string, locale: string) => (currency === 'GHS' ? 'en-GH' : locale);

export interface ContactDetails {
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  address: string | null;
}

/**
 * Official contact channels when the website runs without the API. With the API they come from the admin
 * Settings page (lib/siteDetails.ts). Set a value only once URJ has confirmed it; null channels are not shown.
 */
export const CONTACT: ContactDetails = {
  email: null,
  phone: null,
  whatsapp: null,
  address: null
};

export interface NavItem {
  label: string;
  href: string;
}

/** Primary navigation: the five single-line links of the design's three-zone header. */
export const PRIMARY_NAV: NavItem[] = [
  { label: 'Store', href: '/store' },
  { label: 'Hotels', href: '/hotels' },
  { label: 'Apartments', href: '/apartments' },
  { label: 'About', href: '/about' },
  { label: 'Contact', href: '/contact' }
];

export const POLICY_NAV: NavItem[] = [
  { label: 'Privacy policy', href: '/privacy-policy' },
  { label: 'Terms and conditions', href: '/terms-and-conditions' },
  { label: 'Returns policy', href: '/returns-policy' },
  { label: 'Cancellation policy', href: '/cancellation-policy' }
];
