import type { SiteImage } from '@/lib/types';

/**
 * Registry of the 14 design-reference photographs supplied with the Google AI Studio handoff.
 * Files live in /public/images/urj. Every image is demonstration imagery: it does not depict
 * actual URJ products, hotels or apartments.
 *
 * Alt text describes what each photograph shows, not what it is being used to advertise.
 */

const base = '/images/urj';
const hotelDemoBase = '/images/hotels-demo';

export const IMAGES = {
  heroLifestyle: {
    src: `${base}/hero-lifestyle.jpg`,
    alt: 'Bright boutique interior with a brass clothing rail of neutral-toned garments, a linen sofa and a planted courtyard behind glass doors',
    width: 1376,
    height: 768
  },
  editorialFashionLookbook: {
    src: `${base}/editorial-fashion-lookbook.jpg`,
    alt: 'Model in a draped ivory and olive midi dress holding a tan leather top-handle bag beneath a stone arcade',
    width: 896,
    height: 1200
  },
  editorialBeautyPortrait: {
    src: `${base}/editorial-beauty-portrait.jpg`,
    alt: 'Portrait of a smiling woman with long, glossy dark-brown waves, wearing an ivory linen jacket against a travertine wall',
    width: 896,
    height: 1200
  },
  editorialApplianceShowroom: {
    src: `${base}/editorial-appliance-showroom.jpg`,
    alt: 'Stone and oak kitchen with a stainless-steel French-door refrigerator beside a utility alcove holding a front-load washer and stacked machines',
    width: 1376,
    height: 768
  },
  storeDress: {
    src: `${base}/store-dress.jpg`,
    alt: 'Ivory and olive draped satin midi dress on a dress form beside a travertine plinth in a white studio',
    width: 1200,
    height: 896
  },
  storeBagAndMules: {
    src: `${base}/store-bag-and-mules.jpg`,
    alt: 'Tan pebbled-leather top-handle bag with a brass padlock beside a pair of matching block-heel leather mules on a stone slab',
    width: 1200,
    height: 896,
    focalPoint: '40% 50%'
  },
  storeWig: {
    src: `${base}/store-wig.jpg`,
    alt: 'Long dark-brown body-wave lace wig displayed on a white mannequin head on a stone plinth',
    width: 1200,
    height: 896
  },
  storeRefrigerator: {
    src: `${base}/store-refrigerator.jpg`,
    alt: 'Stainless-steel French-door refrigerator with an external water dispenser against a pale stone wall',
    width: 1200,
    height: 896
  },
  storeWashingMachine: {
    src: `${base}/store-washing-machine.jpg`,
    alt: 'Graphite front-loading washing machine with a dial and digital display in a concrete photography studio',
    width: 1200,
    height: 896
  },
  storeIceChest: {
    src: `${base}/store-ice-chest.jpg`,
    alt: 'Sand-coloured hard-shell ice chest with stainless-steel latches and side handles on a rough stone block',
    width: 1200,
    height: 896
  },
  hotelExteriorEvening: {
    src: `${base}/hotel-exterior-evening.jpg`,
    alt: 'Limestone hotel facade at dusk with warmly lit lounges, terrace seating and a long reflecting pool',
    width: 1376,
    height: 768
  },
  hotelRoom: {
    src: `${base}/hotel-room.jpg`,
    alt: 'Calm bedroom with white linen bedding, an oak-panelled feature wall, brass bedside lamps and sheer curtains',
    width: 1200,
    height: 896
  },
  apartmentLivingSkyline: {
    src: `${base}/apartment-living-skyline.jpg`,
    alt: 'High-floor open-plan living and dining room with floor-to-ceiling windows overlooking a city skyline',
    width: 1376,
    height: 768
  },
  apartmentLoft: {
    src: `${base}/apartment-loft.jpg`,
    alt: 'Open-plan loft with walnut kitchen cabinetry, a stone island with stools, a linen sofa and tall steel-framed windows',
    width: 1200,
    height: 896
  },
  hotelExteriorPalm: {
    src: `${base}/hotel-exterior-palm.jpg`,
    alt: 'Contemporary hotel facade with repeating windows and palm trees in Ho Chi Minh City',
    width: 1600,
    height: 2400
  },
  hotelBedroomSoftLight: {
    src: `${base}/hotel-bedroom-soft-light.jpg`,
    alt: 'Stylish hotel bedroom with soft bedside lighting and neatly arranged bedding',
    width: 1600,
    height: 2031
  },
  hotelReceptionBell: {
    src: `${base}/hotel-reception-bell.jpg`,
    alt: 'Close-up of a classic reception bell on a warm, illuminated hotel counter',
    width: 1600,
    height: 2400
  },
  hotelPoolCorfu: {
    src: `${base}/hotel-pool-corfu.jpg`,
    alt: 'Swimming pool beside palm trees overlooking the Ionian Sea on a sunny day',
    width: 1600,
    height: 1161
  },
  apartmentLivingRoom: {
    src: `${base}/apartment-living-room.jpg`,
    alt: 'Bright modern living room with a neutral sofa, television and abstract wall art',
    width: 1600,
    height: 830
  },
  apartmentModernKitchen: {
    src: `${base}/apartment-modern-kitchen.jpg`,
    alt: 'Modern apartment kitchen with wooden cabinets, a dining table and metal chairs',
    width: 1600,
    height: 1068
  },
  apartmentDemoSkylineLiving: {
    src: '/images/apartments-demo/skyline-living-room.jpg',
    alt: 'Modern living room with a corner sofa, low table and marble-effect television wall',
    width: 1800,
    height: 1195
  },
  apartmentDemoSkylineKitchen: {
    src: '/images/apartments-demo/skyline-kitchen.jpg',
    alt: 'Bright contemporary kitchen with white cabinetry, dark counters and a breakfast bar',
    width: 1800,
    height: 2700
  },
  apartmentDemoSkylineBedroom: {
    src: '/images/apartments-demo/skyline-bedroom.jpg',
    alt: 'Light bedroom with a neatly made bed and a desk beside it',
    width: 1800,
    height: 1280
  },
  apartmentDemoSkylineBuilding: {
    src: '/images/apartments-demo/skyline-building-exterior.jpg',
    alt: 'Concrete apartment building facade with glass-fronted balconies',
    width: 1800,
    height: 1198
  },
  apartmentDemoLoftLiving: {
    src: '/images/apartments-demo/oak-loft-living-room.jpg',
    alt: 'Open-plan living room with exposed brick, a teal sofa and an adjoining kitchen',
    width: 1800,
    height: 1201
  },
  apartmentDemoLoftKitchen: {
    src: '/images/apartments-demo/oak-loft-kitchen.jpg',
    alt: 'Contemporary white kitchen with a compact island and bar stools',
    width: 1800,
    height: 2682
  },
  apartmentDemoLoftBathroom: {
    src: '/images/apartments-demo/oak-loft-bathroom.jpg',
    alt: 'Compact modern bathroom with a white sink, mirror and shower',
    width: 1800,
    height: 1362
  },
  apartmentDemoGardenLiving: {
    src: '/images/apartments-demo/garden-residence-living-room.jpg',
    alt: 'Warm living and dining room with wooden furniture, plants and colorful curtains',
    width: 1800,
    height: 1200
  },
  apartmentDemoGardenKitchen: {
    src: '/images/apartments-demo/garden-residence-kitchen.jpg',
    alt: 'Contemporary home kitchen with dark wood cabinetry, pale counters and a central island',
    width: 1800,
    height: 1200
  },
  apartmentDemoGardenPatio: {
    src: '/images/apartments-demo/garden-residence-patio.jpg',
    alt: 'Apartment patio with a chair, potted plant and large windows',
    width: 1800,
    height: 1201
  },
  hotelRoomSuiteOrnate: {
    src: `${hotelDemoBase}/hotel-room-suite-ornate.jpg`,
    alt: 'Hotel bedroom with ornate carved wood details, warm lighting and white bedding',
    width: 2000,
    height: 2667
  },
  hotelRoomSuiteCity: {
    src: `${hotelDemoBase}/hotel-room-suite-city.jpg`,
    alt: 'Modern hotel bedroom with white bedding, a gray upholstered headboard and framed wall art',
    width: 2000,
    height: 3556
  },
  hotelDiningRoom: {
    src: `${hotelDemoBase}/hotel-dining-room.jpg`,
    alt: 'Formal hotel dining room with set tables, chandeliers and dark wood paneling',
    width: 2000,
    height: 1333
  },
  hotelCourtyardDining: {
    src: `${hotelDemoBase}/hotel-courtyard-dining.jpg`,
    alt: 'Outdoor restaurant tables and wicker chairs beneath a bright courtyard arcade',
    width: 2000,
    height: 2667
  },
  hotelBreakfastTable: {
    src: `${hotelDemoBase}/hotel-breakfast-table.jpg`,
    alt: 'Continental breakfast buffet with sliced bread, rolls, ham and cheese',
    width: 2000,
    height: 1333
  },
  hotelSpaBath: {
    src: `${hotelDemoBase}/hotel-spa-bath.jpg`,
    alt: 'Guest relaxing in a freestanding bathtub beside a large bright window',
    width: 2000,
    height: 1333
  },
  hotelSpaMassage: {
    src: `${hotelDemoBase}/hotel-spa-massage.jpg`,
    alt: 'Therapist giving a guest a foot massage in a softly lit treatment room',
    width: 2000,
    height: 1333
  },
  hotelConferenceZanzibar: {
    src: `${hotelDemoBase}/hotel-conference-zanzibar.jpg`,
    alt: 'Conference room set with rows of green chairs and tables',
    width: 2000,
    height: 1125
  },
  hotelBanquetHall: {
    src: `${hotelDemoBase}/hotel-banquet-hall.jpg`,
    alt: 'Large banquet hall with chandeliers and round dining tables',
    width: 2000,
    height: 1333
  },
  hotelReceptionService: {
    src: `${hotelDemoBase}/hotel-reception-service.jpg`,
    alt: 'Hand pressing a service bell on a hotel reception counter',
    width: 2000,
    height: 1333
  },
  hotelHousekeeping: {
    src: `${hotelDemoBase}/hotel-housekeeping.jpg`,
    alt: 'Two housekeepers making a bed in a sunlit guest room',
    width: 2000,
    height: 1333
  },
  hotelGuestServiceTowels: {
    src: `${hotelDemoBase}/hotel-guest-service-towels.jpg`,
    alt: 'Housekeeper arranging a stack of fresh towels on a bed',
    width: 2000,
    height: 1333
  },
  ghanaTemaCityscape: {
    src: `${hotelDemoBase}/ghana-tema-cityscape.jpg`,
    alt: 'Aerial view of buildings and greenery in Tema, Greater Accra',
    width: 2000,
    height: 1333
  },
  ghanaAccraCoast: {
    src: `${hotelDemoBase}/ghana-accra-coast.jpg`,
    alt: 'Aerial view of colorful beach umbrellas and seating in Accra, Ghana',
    width: 2000,
    height: 1125
  },
  ghanaTakoradiMarket: {
    src: `${hotelDemoBase}/ghana-takoradi-market.jpg`,
    alt: 'Street market in Takoradi, Ghana, with vendors and colorful produce',
    width: 2000,
    height: 3000
  }
} satisfies Record<string, SiteImage>;

export type ImageKey = keyof typeof IMAGES;
