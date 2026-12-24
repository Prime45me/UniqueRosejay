import { IMAGES } from '@/lib/demo/images';
import type { StoreCategory, StoreCategoryGroupInfo } from '@/lib/types';

/**
 * Store category directory. Category names are the client-confirmed Store scope; photography is
 * representative of the category, not of stock. Products come only from the Store API.
 * Slugs match apps/server/src/db/categories.ts.
 */

export const STORE_GROUPS: StoreCategoryGroupInfo[] = [
  {
    id: 'fashion-beauty',
    name: 'Fashion & Beauty',
    description: 'Clothing, accessories and hair, for every day and for the days that call for something more.'
  },
  {
    id: 'home-appliances',
    name: 'Home & Cooling Appliances',
    description: 'Dependable essentials for keeping, cooling and cleaning, at home and on the move.'
  }
];

export const STORE_CATEGORIES: StoreCategory[] = [
  {
    slug: 'dresses-clothing',
    name: 'Clothing & Dresses',
    group: 'fashion-beauty',
    presentationMode: 'fashion',
    description: 'Dresses and wardrobe pieces for work, weekends and occasions.',
    image: IMAGES.storeDress
  },
  {
    slug: 'bags-shoes',
    name: 'Bags & Shoes',
    group: 'fashion-beauty',
    presentationMode: 'fashion',
    description: 'Handbags and footwear to finish an outfit, or to start one.',
    image: IMAGES.storeBagAndMules
  },
  {
    slug: 'wigs',
    name: 'Wigs',
    group: 'fashion-beauty',
    presentationMode: 'beauty',
    description: 'Wigs in a choice of lengths, textures and shades.',
    image: IMAGES.storeWig
  },
  {
    slug: 'ice-chests',
    name: 'Ice Chests',
    group: 'home-appliances',
    presentationMode: 'appliance',
    description: 'Ice chests for travel, catering, gatherings and days outdoors.',
    image: IMAGES.storeIceChest
  },
  {
    slug: 'refrigerators',
    name: 'Refrigerators',
    group: 'home-appliances',
    presentationMode: 'appliance',
    description: 'Refrigerators for kitchens and households of different sizes.',
    image: IMAGES.storeRefrigerator
  },
  {
    slug: 'washing-machines',
    name: 'Washing Machines',
    group: 'home-appliances',
    presentationMode: 'appliance',
    description: 'Washing machines for everyday laundry at home.',
    image: IMAGES.storeWashingMachine
  }
];
