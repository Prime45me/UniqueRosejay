import { SITE_URL } from '@/lib/site';

/** Structured data for search engines. It needs absolute addresses, so nothing is rendered until SITE_URL is set. */
export function JsonLd({ data }: { data: object }) {
  if (!SITE_URL) return null;
  // Escaping "<" stops any text value from closing the script element.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}
