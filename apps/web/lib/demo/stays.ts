import { IMAGES } from '@/lib/demo/images';
import type { Showcase } from '@/lib/types';

/**
 * Hotels and Apartments showcase content.
 *
 * Photography is representative and authorised by the client as temporary. The copy describes a style
 * of stay or living, never a specific property: do not add rates, availability, facilities, capacities,
 * addresses or awards here until URJ supplies them (docs/CLIENT_REQUIREMENTS.md).
 */

export const HOTEL_SHOWCASES: Showcase[] = [
  {
    slug: 'courtyard-hotel',
    name: 'The Courtyard',
    tagline: 'Shade, stone and unhurried mornings',
    summary: 'A quieter kind of stay, drawn around open-air spaces, natural materials and soft evening light.',
    story:
      'Some stays are remembered for a view. Others for the feeling of stepping out of the heat and into a cool, calm courtyard. This is hospitality at an easy pace, where the space between things matters as much as the things themselves.',
    images: [IMAGES.hotelExteriorPalm, IMAGES.hotelRoomSuiteCity, IMAGES.hotelCourtyardDining],
    spaces: [
      {
        kicker: 'Rooms',
        name: 'A room to exhale in',
        description: 'Crisp linen, warm timber and light that softens through the day. Rooms made for rest first.',
        image: IMAGES.hotelRoomSuiteCity
      },
      {
        kicker: 'Rooms',
        name: 'Detail worth noticing',
        description: 'Carved wood, layered lamplight and texture bring character to a room without crowding it.',
        image: IMAGES.hotelRoomSuiteOrnate
      },
      {
        kicker: 'Dining',
        name: 'Tables in the open air',
        description: 'Breakfast that runs a little long, and evenings that begin outside under the arcade.',
        image: IMAGES.hotelCourtyardDining
      },
      {
        kicker: 'Leisure',
        name: 'Time by the water',
        description: 'Palms, sun and a slower hour or two. The part of the day with nothing planned.',
        image: IMAGES.hotelPoolCorfu
      }
    ]
  },
  {
    slug: 'harborview-hotel',
    name: 'The Harbour',
    tagline: 'Composed, well-run and ready for the day',
    summary: 'A polished stay for people with somewhere to be: calm rooms, considered service and space to gather.',
    story:
      'Good hospitality is often quiet. A warm welcome, a room that is exactly as it should be, and a table ready when you need one. This is a setting for work and occasion, with comfort never treated as an afterthought.',
    images: [IMAGES.hotelRoom, IMAGES.hotelDiningRoom, IMAGES.hotelReceptionService],
    spaces: [
      {
        kicker: 'Rooms',
        name: 'Calm by design',
        description: 'Oak, brass and white linen. A clear, settled room to return to at the end of the day.',
        image: IMAGES.hotelRoom
      },
      {
        kicker: 'Welcome',
        name: 'Service with presence',
        description: 'Attention that arrives when it is wanted and steps back when it is not.',
        image: IMAGES.hotelReceptionBell
      },
      {
        kicker: 'Dining',
        name: 'A formal table',
        description: 'Set places, low light and a sense of occasion for the meals that deserve one.',
        image: IMAGES.hotelDiningRoom
      },
      {
        kicker: 'Gatherings',
        name: 'Rooms for occasions',
        description: 'From a working session to a celebration, a setting that rises to the moment.',
        image: IMAGES.hotelBanquetHall
      }
    ]
  }
];

export const APARTMENT_SHOWCASES: Showcase[] = [
  {
    slug: 'skyline-residence',
    name: 'Skyline',
    tagline: 'Contemporary city living',
    summary: 'Clean lines, generous light and rooms that open easily into one another.',
    story:
      'City living works best when home feels clear. Pale surfaces, simple forms and a place for everything leave room for the day itself.',
    images: [
      IMAGES.apartmentDemoSkylineLiving,
      IMAGES.apartmentDemoSkylineKitchen,
      IMAGES.apartmentDemoSkylineBedroom,
      IMAGES.apartmentDemoSkylineBuilding
    ],
    spaces: [
      {
        kicker: 'Living',
        name: 'Room to settle',
        description: 'A low, comfortable living space arranged for company as much as for quiet evenings.',
        image: IMAGES.apartmentDemoSkylineLiving
      },
      {
        kicker: 'Kitchen',
        name: 'Bright and practical',
        description: 'White cabinetry and dark counters keep the everyday kitchen calm and easy to use.',
        image: IMAGES.apartmentDemoSkylineKitchen
      },
      {
        kicker: 'Bedroom',
        name: 'A quieter corner',
        description: 'Soft light, simple furniture and a desk close by for the start or end of the day.',
        image: IMAGES.apartmentDemoSkylineBedroom
      }
    ]
  },
  {
    slug: 'oak-loft',
    name: 'Oak Loft',
    tagline: 'Warm, open and full of character',
    summary: 'Exposed texture and a single generous space, with cooking, eating and living side by side.',
    story:
      'A loft asks you to live a little more openly. Brick, colour and natural light do most of the work, and the rest is yours to arrange.',
    images: [IMAGES.apartmentDemoLoftLiving, IMAGES.apartmentDemoLoftKitchen, IMAGES.apartmentDemoLoftBathroom],
    spaces: [
      {
        kicker: 'Living',
        name: 'One open room',
        description: 'Living and kitchen areas share the same light, so nobody is ever far from the conversation.',
        image: IMAGES.apartmentDemoLoftLiving
      },
      {
        kicker: 'Kitchen',
        name: 'A place to perch',
        description: 'A compact island that moves easily from morning coffee to evening cooking.',
        image: IMAGES.apartmentDemoLoftKitchen
      },
      {
        kicker: 'Bathroom',
        name: 'Simple and fresh',
        description: 'White fittings and clean edges make a small room feel considered.',
        image: IMAGES.apartmentDemoLoftBathroom
      }
    ]
  },
  {
    slug: 'garden-residence',
    name: 'Garden',
    tagline: 'Family rooms with a softer edge',
    summary: 'Wood, plants and colour, with an outdoor corner that draws the day out a little longer.',
    story:
      'Homes gather life over time. Warm timber, greenery and a comfortable table give a household somewhere to come together.',
    images: [IMAGES.apartmentDemoGardenLiving, IMAGES.apartmentDemoGardenKitchen, IMAGES.apartmentDemoGardenPatio],
    spaces: [
      {
        kicker: 'Living',
        name: 'The heart of the home',
        description: 'Living and dining side by side, with natural wood and plants throughout.',
        image: IMAGES.apartmentDemoGardenLiving
      },
      {
        kicker: 'Kitchen',
        name: 'Made for cooking together',
        description: 'Dark timber, pale counters and an island with space for more than one pair of hands.',
        image: IMAGES.apartmentDemoGardenKitchen
      },
      {
        kicker: 'Outdoors',
        name: 'A breath of air',
        description: 'A chair, a plant and an open door: often all an evening needs.',
        image: IMAGES.apartmentDemoGardenPatio
      }
    ]
  }
];
