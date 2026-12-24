/** Display types for the content-led public pages. The Store catalogue uses lib/store/types.ts. */

export interface SiteImage {
  /** Path under /public. */
  src: string;
  /** Meaningful description of what the photograph shows. */
  alt: string;
  /** Intrinsic pixel size of the source file. */
  width: number;
  height: number;
  /** CSS object-position focal point used when the frame crops the image (default: centre). */
  focalPoint?: string;
}

export type ProductPresentationMode = 'fashion' | 'beauty' | 'appliance';

export type StoreCategoryGroup = 'fashion-beauty' | 'home-appliances';

export interface StoreCategory {
  slug: string;
  name: string;
  group: StoreCategoryGroup;
  presentationMode: ProductPresentationMode;
  description: string;
  image: SiteImage;
}

export interface StoreCategoryGroupInfo {
  id: StoreCategoryGroup;
  name: string;
  description: string;
}

/** One photographed theme within a Hotels or Apartments showcase. */
export interface ShowcaseSpace {
  kicker: string;
  name: string;
  description: string;
  image: SiteImage;
}

/**
 * A Hotels or Apartments showcase: photography and a style of stay or living. It deliberately has no
 * fields for rates, availability, capacity, facilities or addresses, because URJ has not supplied them.
 */
export interface Showcase {
  slug: string;
  name: string;
  tagline: string;
  summary: string;
  story: string;
  images: SiteImage[];
  /** Wide aerial photograph (e.g. drone photography). The section appears once an image is supplied. */
  aerial?: SiteImage;
  spaces: ShowcaseSpace[];
}
