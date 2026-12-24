/**
 * The client-confirmed Store categories (docs/ASSUMPTIONS.md). Shared by the category setup script and
 * the local demonstration seed. Contains no products, prices or stock.
 */
const IMG = '/images/urj';

export const GROUPS = [
  {
    slug: 'fashion-beauty',
    name: 'Fashion & Beauty',
    description: 'Clothing, accessories and hair, for every day and for the days that call for something more.',
    mode: 'fashion'
  },
  {
    slug: 'home-appliances',
    name: 'Home & Cooling Appliances',
    description: 'Dependable essentials for keeping, cooling and cleaning, at home and on the move.',
    mode: 'appliance'
  }
] as const;

export const CATEGORIES = [
  { slug: 'dresses-clothing', parent: 'fashion-beauty', name: 'Clothing & Dresses', mode: 'fashion', description: 'Dresses and wardrobe pieces for work, weekends and occasions.', image: `${IMG}/store-dress.jpg`, alt: 'Ivory and olive draped midi dress on a dress form in a white studio' },
  { slug: 'bags-shoes', parent: 'fashion-beauty', name: 'Bags & Shoes', mode: 'fashion', description: 'Handbags and footwear to finish an outfit, or to start one.', image: `${IMG}/store-bag-and-mules.jpg`, alt: 'Tan leather top-handle bag beside matching block-heel mules' },
  { slug: 'wigs', parent: 'fashion-beauty', name: 'Wigs', mode: 'beauty', description: 'Wigs in a choice of lengths, textures and shades.', image: `${IMG}/store-wig.jpg`, alt: 'Long dark-brown body-wave wig on a mannequin head' },
  { slug: 'ice-chests', parent: 'home-appliances', name: 'Ice Chests', mode: 'appliance', description: 'Ice chests for travel, catering, gatherings and days outdoors.', image: `${IMG}/store-ice-chest.jpg`, alt: 'Sand-coloured hard-shell ice chest with steel latches' },
  { slug: 'refrigerators', parent: 'home-appliances', name: 'Refrigerators', mode: 'appliance', description: 'Refrigerators for kitchens and households of different sizes.', image: `${IMG}/store-refrigerator.jpg`, alt: 'Stainless-steel French-door refrigerator against a stone wall' },
  { slug: 'washing-machines', parent: 'home-appliances', name: 'Washing Machines', mode: 'appliance', description: 'Washing machines for everyday laundry at home.', image: `${IMG}/store-washing-machine.jpg`, alt: 'Graphite front-loading washing machine in a studio' }
] as const;
