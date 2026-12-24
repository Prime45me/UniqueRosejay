import { APARTMENT_SHOWCASES, HOTEL_SHOWCASES } from '@/lib/demo/stays';
import { STORE_CATEGORIES, STORE_GROUPS } from '@/lib/demo/store';
import type { CategoryGroup } from '@/lib/store/types';

/**
 * Content access layer for the content-led pages. Pages read content only through these functions, so
 * a body can later be swapped for an API call. Import from Server Components only.
 */

export async function getStoreCategories() {
  return STORE_CATEGORIES;
}

/** The category directory in the Store API's shape, used when the catalogue has no categories yet. */
export function categoryDirectory(): CategoryGroup[] {
  return STORE_GROUPS.map((group) => {
    const categories = STORE_CATEGORIES.filter((category) => category.group === group.id);
    return {
      slug: group.id,
      name: group.name,
      description: group.description,
      presentationMode: categories[0].presentationMode,
      categories: categories.map((category) => ({
        slug: category.slug,
        name: category.name,
        description: category.description,
        presentationMode: category.presentationMode,
        image: { src: category.image.src, alt: category.image.alt },
        productCount: 0
      }))
    };
  });
}

export async function getHotels() {
  return HOTEL_SHOWCASES;
}

export async function getHotel(slug: string) {
  return HOTEL_SHOWCASES.find((hotel) => hotel.slug === slug);
}

export async function getApartments() {
  return APARTMENT_SHOWCASES;
}

export async function getApartment(slug: string) {
  return APARTMENT_SHOWCASES.find((apartment) => apartment.slug === slug);
}
