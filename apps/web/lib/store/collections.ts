import type { SiteImage } from '@/lib/types';

/**
 * Store sections (Women, Men, Children, Bags, Shoes) and the pieces shown in them.
 *
 * `supplied` pieces are photographs provided by URJ. `style` pieces are licensed stock photographs that
 * suggest a look; they are labelled "Style idea" and never presented as URJ stock. No piece has a price
 * or availability because URJ has not supplied either. Sources: docs/ASSET_ATTRIBUTION.md.
 */

export type CollectionSlug = 'women' | 'men' | 'children' | 'bags' | 'shoes';

export interface LookbookItem {
  slug: string;
  name: string;
  description: string;
  source: 'supplied' | 'style';
  collections: CollectionSlug[];
  /** Matching Store category (apps/server/src/db/categories.ts). */
  category: 'dresses-clothing' | 'bags-shoes';
  image: SiteImage;
}

export interface Collection {
  slug: CollectionSlug;
  name: string;
  title: string;
  description: string;
  /** Wording for search results and link previews. */
  seoTitle: string;
  seoDescription: string;
  cover: SiteImage;
}

const photo = (file: string, alt: string, width: number, height: number, focalPoint?: string): SiteImage => ({
  src: `/images/store/${file}.jpg`,
  alt,
  width,
  height,
  focalPoint
});

export const LOOKBOOK: LookbookItem[] = [
  // Women
  {
    slug: 'red-print-gown', name: 'Red print statement gown', description: 'Full length with draped sleeves, for occasions that deserve colour.',
    source: 'style', collections: ['women'], category: 'dresses-clothing',
    image: photo('women-red-print-gown', 'Smiling woman in a full-length red and gold print gown with draped sleeves and a headwrap', 1200, 1800, '50% 30%')
  },
  {
    slug: 'blue-maxi-dress', name: 'Blue print maxi dress', description: 'Long sleeves and a soft, flowing skirt in layered blues.',
    source: 'style', collections: ['women'], category: 'dresses-clothing',
    image: photo('women-blue-maxi-dress', 'Woman in a long-sleeved blue print maxi dress seated on a park bench', 1200, 1800, '50% 75%')
  },
  {
    slug: 'black-evening-gown', name: 'Black off-shoulder evening gown', description: 'A clean, floor-length line for dinners and celebrations.',
    source: 'style', collections: ['women'], category: 'dresses-clothing',
    image: photo('women-black-evening-gown', 'Smiling woman in a floor-length black off-shoulder evening gown', 1200, 1800, '50% 40%')
  },
  {
    slug: 'white-blouse-red-skirt', name: 'White blouse and tiered red skirt', description: 'Crisp on top, full of movement below.',
    source: 'style', collections: ['women'], category: 'dresses-clothing',
    image: photo('women-white-blouse-red-skirt', 'Woman in a white blouse with a belted, tiered red skirt', 1200, 1800, '50% 60%')
  },
  {
    slug: 'satin-blouse-wide-trousers', name: 'Satin blouse and wide-leg trousers', description: 'An easy pairing for work that carries into the evening.',
    source: 'style', collections: ['women'], category: 'dresses-clothing',
    image: photo('women-satin-blouse-trousers', 'Woman in a white satin blouse and dark wide-leg trousers seated on a white block', 1200, 2034, '50% 40%')
  },
  {
    slug: 'ruffle-collar-blouse', name: 'Ruffle-collar satin blouse', description: 'Full sleeves and a ruffled neckline, worn here with denim.',
    source: 'style', collections: ['women'], category: 'dresses-clothing',
    image: photo('women-ruffle-collar-blouse', 'Woman in a pearl satin blouse with a ruffled collar and blue jeans', 1200, 1800, '50% 45%')
  },
  {
    slug: 'black-lace-dress', name: 'Black lace midi dress', description: 'High neck, long sleeves and a softly ruffled hem.',
    source: 'style', collections: ['women'], category: 'dresses-clothing',
    image: photo('women-black-lace-dress', 'Smiling woman in a long-sleeved black lace midi dress seated beside lilies', 1200, 1800, '50% 55%')
  },
  // Men
  {
    slug: 'seahorse-print-shirt', name: 'Navy seahorse print shirt', description: 'Long-sleeved, with a pale blue print fading into deep navy.',
    source: 'supplied', collections: ['men'], category: 'dresses-clothing',
    image: photo('men-seahorse-print-shirt', 'Navy long-sleeved shirt with a pale blue seahorse and ring print, on a hanger', 575, 820)
  },
  {
    slug: 'butterfly-print-shirt', name: 'Black butterfly print shirt', description: 'Butterflies and blooms placed at the shoulder and cuffs.',
    source: 'supplied', collections: ['men'], category: 'dresses-clothing',
    image: photo('men-butterfly-print-shirt', 'Black long-sleeved shirt with butterfly and yellow flower prints, on a hanger', 565, 820)
  },
  {
    slug: 'peacock-floral-shirt', name: 'White peacock floral shirt', description: 'A peacock among large, richly coloured flowers on white.',
    source: 'supplied', collections: ['men'], category: 'dresses-clothing',
    image: photo('men-peacock-floral-shirt', 'White long-sleeved shirt with a peacock and large multicoloured flowers, on a hanger', 610, 840)
  },
  {
    slug: 'textured-polo-shirts', name: 'Textured polo shirts', description: 'Shown in navy, grey, brown, white, black, pale blue and green.',
    source: 'supplied', collections: ['men'], category: 'dresses-clothing',
    image: photo('men-textured-polos', 'Seven folded textured polo shirts fanned out from navy to green', 1080, 1000, '35% 50%')
  },
  {
    slug: 'white-medallion-shirt', name: 'White medallion shirt', description: 'Long-sleeved white shirt with a studded medallion.',
    source: 'supplied', collections: ['men'], category: 'dresses-clothing',
    image: photo('men-medallion-shirt', 'White long-sleeved shirt with a round studded medallion on the front, on a hanger', 580, 840)
  },
  {
    slug: 'starfish-print-shirt', name: 'Black starfish print shirt', description: 'Shells, coral and starfish in white on black.',
    source: 'supplied', collections: ['men'], category: 'dresses-clothing',
    image: photo('men-starfish-print-shirt', 'Black long-sleeved shirt with white shell, coral and starfish prints, on a hanger', 610, 850)
  },
  {
    slug: 'palm-scroll-print-shirt', name: 'Black and white scroll print shirt', description: 'Palm leaves and ornate scrollwork from collar to cuff.',
    source: 'supplied', collections: ['men'], category: 'dresses-clothing',
    image: photo('men-palm-scroll-shirt', 'Black and white long-sleeved shirt with palm leaf and scroll prints, on a hanger', 680, 880)
  },
  // Children
  {
    slug: 'childrens-track-sets', name: 'Children’s T-shirt and trouser sets', description: 'Matching sets shown in red, white, black and pink.',
    source: 'supplied', collections: ['children'], category: 'dresses-clothing',
    image: photo('children-track-sets', 'Child modelling matching T-shirt and trouser sets in red, white, black and pink', 768, 1365)
  },
  {
    slug: 'childrens-floral-dress', name: 'Mustard floral dress', description: 'Puffed sleeves and a contrast collar.',
    source: 'style', collections: ['children'], category: 'dresses-clothing',
    image: photo('children-floral-dress', 'Mustard floral children’s dress on a wooden clothes rail', 1200, 1800, '40% 65%')
  },
  {
    slug: 'childrens-coats-and-dresses', name: 'Soft coats and gingham', description: 'Warm layers and checked dresses for little ones.',
    source: 'style', collections: ['children'], category: 'dresses-clothing',
    image: photo('children-coats-and-dresses', 'Children’s fleece coat and gingham dresses on bear-shaped hangers', 1200, 1684, '40% 70%')
  },
  {
    slug: 'childrens-neutral-knits', name: 'Everyday knits', description: 'Comfortable knitwear in cream, sand and brown.',
    source: 'style', collections: ['children'], category: 'dresses-clothing',
    image: photo('children-neutral-knits', 'Neutral children’s knitwear on wooden hangers beside a toy lion', 1200, 1600)
  },
  {
    slug: 'baby-rompers', name: 'Baby rompers', description: 'Light, buttoned pieces for the smallest wardrobes.',
    source: 'style', collections: ['children'], category: 'dresses-clothing',
    image: photo('children-baby-rompers', 'Green, striped and checked baby rompers hanging from wooden pegs', 1200, 1800, '45% 45%')
  },
  {
    slug: 'pink-knit-and-party-shoes', name: 'Pink knit and party shoes', description: 'An openwork knit with glittered shoes to match.',
    source: 'style', collections: ['children'], category: 'dresses-clothing',
    image: photo('children-pink-knit-and-shoes', 'Pink openwork knitted baby dress with pink glitter shoes', 1200, 1600)
  },
  {
    slug: 'childrens-blue-separates', name: 'Blue mix-and-match separates', description: 'Stripes, knits and soft trousers for every day.',
    source: 'style', collections: ['children'], category: 'dresses-clothing',
    image: photo('children-blue-separates', 'Children’s tops and trousers in blue, grey and stripes', 1200, 800)
  },
  // Bags
  {
    slug: 'business-backpacks', name: 'Business backpacks', description: 'Structured backpacks shown in black, grey and light grey.',
    source: 'supplied', collections: ['bags', 'men'], category: 'bags-shoes',
    image: photo('bag-backpack-range', 'Six structured backpacks in black, grey and light grey arranged on plinths', 832, 1283)
  },
  {
    slug: 'grey-travel-backpack', name: 'Grey travel backpack', description: 'A roomy backpack with side straps and a front pocket.',
    source: 'supplied', collections: ['bags', 'men'], category: 'bags-shoes',
    image: photo('bag-grey-travel-backpack', 'Man on a city street wearing a grey travel backpack', 848, 1264, '50% 45%')
  },
  {
    slug: 'hard-shell-suitcase', name: 'Black hard-shell suitcase', description: 'A ribbed travelling case with four wheels and a pull handle.',
    source: 'supplied', collections: ['bags'], category: 'bags-shoes',
    image: photo('bag-hard-shell-suitcase', 'Black ribbed hard-shell suitcase on four wheels being pulled through a station', 768, 1365, '50% 75%')
  },
  {
    slug: 'textured-tote-bags', name: 'Textured tote bags', description: 'Tall-handled totes in black and chestnut.',
    source: 'style', collections: ['bags', 'women'], category: 'bags-shoes',
    image: photo('bag-croc-effect-totes', 'Black and chestnut textured tote bags with tall handles', 1200, 1200, '60% 50%')
  },
  {
    slug: 'structured-handbags', name: 'Structured handbags', description: 'Top-handle shapes in burgundy, black and blue.',
    source: 'style', collections: ['bags', 'women'], category: 'bags-shoes',
    image: photo('bag-structured-handbags', 'Burgundy, black and blue structured handbags on a grey plinth', 1200, 1799, '50% 85%')
  },
  {
    slug: 'top-handle-satchels', name: 'Top-handle satchels', description: 'Neat, boxy satchels in tan, brown, grey and red.',
    source: 'style', collections: ['bags'], category: 'bags-shoes',
    image: photo('bag-leather-top-handle', 'Row of tan, brown, grey and red top-handle satchels on a shelf', 1200, 800, '20% 50%')
  },
  // Shoes
  {
    slug: 'tan-slingbacks', name: 'Tan square-toe slingbacks', description: 'A low heel and a slim ankle strap.',
    source: 'style', collections: ['shoes', 'women'], category: 'bags-shoes',
    image: photo('shoes-tan-slingbacks', 'Tan square-toe slingback shoes on a white background', 1200, 1800, '50% 80%')
  },
  {
    slug: 'red-stiletto-heels', name: 'Red stiletto heels', description: 'High-shine heels for evenings out.',
    source: 'style', collections: ['shoes', 'women'], category: 'bags-shoes',
    image: photo('shoes-red-stiletto', 'Glossy red stiletto heel against a pink background', 1200, 1800, '50% 75%')
  },
  {
    slug: 'red-open-toe-heels', name: 'Red open-toe heels', description: 'A satin finish with a softly rounded toe.',
    source: 'style', collections: ['shoes'], category: 'bags-shoes',
    image: photo('shoes-red-open-toe', 'Pair of red satin open-toe heels on a pale surface', 1200, 800, '15% 50%')
  },
  {
    slug: 'brown-derby-shoes', name: 'Brown derby shoes', description: 'Burnished lace-ups for work and occasions.',
    source: 'style', collections: ['shoes', 'men'], category: 'bags-shoes',
    image: photo('shoes-brown-derby', 'Burnished brown lace-up shoes on a wooden table', 1200, 795, '58% 50%')
  },
  {
    slug: 'polished-lace-ups', name: 'Polished lace-up shoes', description: 'A slim, dark brown dress shoe.',
    source: 'style', collections: ['shoes', 'men'], category: 'bags-shoes',
    image: photo('shoes-polished-lace-ups', 'Polished dark brown lace-up shoes against a yellow background', 1200, 798, '55% 50%')
  },
  {
    slug: 'ankle-boots', name: 'Ankle boots', description: 'Chelsea, buckle and lace-up styles in black and brown.',
    source: 'style', collections: ['shoes'], category: 'bags-shoes',
    image: photo('shoes-boots-range', 'Black and brown ankle boots laid out on a dark background', 1200, 1200)
  },
  {
    slug: 'childrens-leather-shoes', name: 'Children’s lace-up shoes', description: 'Soft brown shoes for small feet.',
    source: 'style', collections: ['shoes', 'children'], category: 'bags-shoes',
    image: photo('children-leather-shoes', 'Small brown lace-up children’s shoes on a patterned blanket', 1200, 800, '35% 50%')
  }
];

const cover = (slug: string) => LOOKBOOK.find((item) => item.slug === slug)!.image;

export const COLLECTIONS: Collection[] = [
  { slug: 'women', name: 'Women', title: 'Women’s fashion', description: 'Gowns, dresses, blouses, bags and heels, from the working week to the big occasion.',
    seoTitle: 'Women’s Clothing, Dresses, Bags & Heels',
    seoDescription: 'Explore women’s fashion from the URJ Store: gowns, maxi dresses, blouses, handbags and heels for work, weekends and occasions. Send an enquiry to buy.',
    cover: cover('black-evening-gown') },
  { slug: 'men', name: 'Men', title: 'Men’s fashion', description: 'Printed shirts, polos, backpacks and shoes with something to say.',
    seoTitle: 'Men’s Shirts, Polos, Bags & Shoes',
    seoDescription: 'Explore men’s fashion from the URJ Store: printed long-sleeved shirts, textured polos, backpacks and dress shoes. Send an enquiry to buy.',
    cover: cover('peacock-floral-shirt') },
  { slug: 'children', name: 'Children', title: 'Children’s clothing', description: 'Dresses, knits, rompers and first shoes for the little ones.',
    seoTitle: 'Children’s Clothing, Sets & Shoes',
    seoDescription: 'Explore children’s clothing from the URJ Store: matching sets, dresses, knits, baby rompers and first shoes. Send an enquiry to buy.',
    cover: cover('childrens-floral-dress') },
  { slug: 'bags', name: 'Bags', title: 'Bags & luggage', description: 'Handbags, backpacks and travelling cases for every kind of day.',
    seoTitle: 'Handbags, Backpacks & Suitcases',
    seoDescription: 'Explore bags from the URJ Store: handbags, totes, business and travel backpacks, and hard-shell suitcases. Send an enquiry to buy.',
    cover: cover('hard-shell-suitcase') },
  { slug: 'shoes', name: 'Shoes', title: 'Shoes', description: 'Heels, slingbacks, lace-ups and boots to finish the look.',
    seoTitle: 'Heels, Dress Shoes & Boots',
    seoDescription: 'Explore shoes from the URJ Store: heels, slingbacks, lace-ups, ankle boots and children’s shoes. Send an enquiry to buy.',
    cover: cover('tan-slingbacks') }
];

export const collectionHref = (slug: CollectionSlug) => `/store/collections/${slug}`;
export const getCollection = (slug: string) => COLLECTIONS.find((collection) => collection.slug === slug);
export const itemsIn = (slug: CollectionSlug) => LOOKBOOK.filter((item) => item.collections.includes(slug));
/** The Store category whose products belong beside a section's photographs. */
export const storeCategoryFor = (slug: CollectionSlug): LookbookItem['category'] =>
  slug === 'bags' || slug === 'shoes' ? 'bags-shoes' : 'dresses-clothing';
export const getLookbookItem = (slug?: string) => LOOKBOOK.find((item) => item.slug === slug);

/** Pieces for a Store category or group slug, used while the catalogue lists no products there. */
export const itemsForCategory = (slug?: string) =>
  slug === 'fashion-beauty' ? LOOKBOOK : LOOKBOOK.filter((item) => item.category === slug);
