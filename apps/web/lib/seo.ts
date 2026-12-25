import type { Metadata } from 'next';
import { IMAGES } from '@/lib/demo/images';
import { SITE, SITE_URL } from '@/lib/site';
import type { SiteImage } from '@/lib/types';

/** The home page photograph at link-preview size; messaging apps can skip large files. */
const SHARE_IMAGE: SiteImage = { ...IMAGES.heroLifestyle, src: '/images/urj/share.jpg', width: 1200, height: 630 };

interface PageSeo {
  title: string;
  description: string;
  /** Main address of the page, without filters or tracking parameters. */
  path: string;
  image?: SiteImage;
  /** False keeps the page out of search results; links on it are still followed. */
  index?: boolean;
  /** Uses the title as written instead of adding the business name. */
  absoluteTitle?: boolean;
}

/** Search and link-preview metadata for one page. Absolute addresses are left out until SITE_URL is set. */
export function pageMetadata({ title, description, path, image = SHARE_IMAGE, index = true, absoluteTitle }: PageSeo): Metadata {
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: SITE_URL ? { canonical: path } : undefined,
    robots: index ? undefined : { index: false, follow: true },
    openGraph: {
      title,
      description,
      siteName: SITE.name,
      type: 'website',
      locale: 'en',
      url: SITE_URL ? path : undefined,
      images: SITE_URL ? [{ url: image.src, width: image.width, height: image.height, alt: image.alt }] : undefined
    }
  };
}

/** Business and website details for search engines. Only facts already held in lib/site.ts are included. */
export const siteJsonLd = () => ({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: SITE.name,
      alternateName: [SITE.abbreviation, SITE.shortName],
      url: SITE_URL,
      logo: `${SITE_URL}/icon.svg`,
      description: SITE.description
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      name: SITE.name,
      alternateName: [SITE.shortName, SITE.abbreviation],
      url: SITE_URL,
      inLanguage: 'en',
      publisher: { '@id': `${SITE_URL}/#organization` }
    }
  ]
});

export const breadcrumbJsonLd = (trail: { name: string; path: string }[]) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: trail.map(({ name, path }, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name,
    item: `${SITE_URL}${path}`
  }))
});
