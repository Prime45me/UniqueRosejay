/**
 * Display types for the Phase 2 customer-facing pages.
 *
 * These are intentionally narrower than the production models in the design handoff
 * (DOMAIN_MODELS.md): no prices, currencies, stock levels or availability are modelled,
 * because none of those have been confirmed by the business yet.
 */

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

export type StoreCategoryGroup = 'fashion-beauty' | 'home-cooling';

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
  kicker: string;
  title: string;
  description: string;
  banner: SiteImage;
}

export interface ProductSpecification {
  label: string;
  value: string;
}

export interface Swatch {
  name: string;
  hex: string;
}

export interface DemoProduct {
  slug: string;
  /** Demonstration reference — not a real SKU. */
  reference: string;
  name: string;
  categorySlug: string;
  presentationMode: ProductPresentationMode;
  shortDescription: string;
  images: SiteImage[];
  editorialNote?: string;
  sizes?: string[];
  sizeLabel?: string;
  swatches?: Swatch[];
  highlightSpec?: string;
  specifications?: ProductSpecification[];
}

export interface DemoRoomTier {
  name: string;
  category?: string;
  description?: string;
  bedConfiguration: string;
  sizeSqm: number;
  maxGuests: number;
  view?: string;
  images?: SiteImage[];
  amenities: string[];
  includedServices?: string[];
  accessibilityFeatures?: string[];
}

export interface DemoDiningVenue {
  name: string;
  kind: string;
  cuisine: string;
  style: string;
  description: string;
  hours: string;
  roomService: string;
  dietaryNotes: string;
  images: SiteImage[];
}

export interface DemoWellnessFacility {
  name: string;
  kind: string;
  description: string;
  access: string;
  images: SiteImage[];
}

export interface DemoEventVenue {
  name: string;
  kind: string;
  description: string;
  areaSqm?: number;
  capacities: { layout: string; guests?: number }[];
  features: string[];
  images: SiteImage[];
}

export interface DemoGuestService {
  name: string;
  description: string;
  availability: string;
  images?: SiteImage[];
}

export interface DemoHotelOffer {
  name: string;
  description: string;
  inclusions: string[];
  eligibility: string;
  validity: string;
  conditions: string;
  images: SiteImage[];
}

export interface DemoDestinationExperience {
  name: string;
  kind: string;
  description: string;
  distance: string;
  images: SiteImage[];
}

export interface DemoHotel {
  slug: string;
  name: string;
  isDemo: true;
  locationLabel: string;
  summary: string;
  description: string;
  propertyCharacter: string;
  locationDescription: string;
  architectureDescription: string;
  images: SiteImage[];
  highlights: string[];
  checkInTime: string;
  checkOutTime: string;
  rooms: DemoRoomTier[];
  dining?: DemoDiningVenue[];
  wellness?: DemoWellnessFacility[];
  eventVenues?: DemoEventVenue[];
  services?: DemoGuestService[];
  offers?: DemoHotelOffer[];
  destination?: DemoDestinationExperience[];
}

export type ApartmentArrangement = 'short-term' | 'monthly-serviced' | 'long-term' | 'flexible';

export interface DemoApartmentSpace {
  name: string;
  description: string;
  image: SiteImage;
}

export interface DemoApartmentFeature {
  name: string;
  description: string;
}

export interface DemoApartmentPolicy {
  label: string;
  value: string;
}

export interface DemoApartment {
  slug: string;
  name: string;
  isDemo: true;
  locationLabel: string;
  locationDescription: string;
  arrangement: ApartmentArrangement;
  arrangementDescription: string;
  furnishing: string;
  bedrooms: number;
  bathrooms: number;
  areaSqm: number;
  utilitiesIncluded: boolean;
  summary: string;
  propertyCharacter: string;
  layoutDescription: string;
  images: SiteImage[];
  spaces?: DemoApartmentSpace[];
  amenities?: string[];
  facilities?: DemoApartmentFeature[];
  services?: DemoApartmentFeature[];
  policyNotes?: DemoApartmentPolicy[];
}
