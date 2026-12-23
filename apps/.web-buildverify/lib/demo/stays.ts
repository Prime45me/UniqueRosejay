import { IMAGES } from '@/lib/demo/images';
import type { ApartmentArrangement, DemoApartment, DemoHotel } from '@/lib/types';

/**
 * DEMONSTRATION DATA — Hotels and Apartments.
 *
 * Illustrative listings adapted from the AI Studio prototype. Names no longer carry URJ or
 * RoseJay branding, locations are generic samples, and every rate, availability count, deposit and
 * minimum-stay policy has been removed: hotel/apartment ownership, pricing and rental terms are
 * unconfirmed (docs/ASSUMPTIONS.md). Replace with GET /api/hotels and GET /api/apartments later.
 */

export const DEMO_HOTELS: DemoHotel[] = [
  {
    slug: 'courtyard-hotel',
    name: 'The Courtyard Hotel',
    isDemo: true,
    locationLabel: 'Sample Ghana coastal district',
    summary:
      'Limestone architecture around a reflecting pool, with terrace lounges and calm, tailored rooms.',
    description:
      'Demonstrates a boutique-hotel profile with an illustrative property story, sample room tiers and optional hospitality sections.',
    propertyCharacter:
      'A quiet, design-led city retreat is used here to demonstrate how a property can express its own character. The name, architecture and guest experience are illustrative, not a real URJ hotel.',
    locationDescription:
      'An invented regional label. No specific address, nearby attractions, transport routes or journey times are verified.',
    architectureDescription:
      'The sample narrative pairs pale stone, planted courtyards and shaded outdoor seating to show how architectural details can shape a stay.',
    images: [IMAGES.hotelExteriorPalm, IMAGES.hotelRoomSuiteCity, IMAGES.hotelCourtyardDining],
    highlights: ['Courtyard terrace & lounge', 'Reflecting-pool garden', 'Dedicated workspace', 'Arrival requests by note'],
    checkInTime: '15:00',
    checkOutTime: '11:00',
    rooms: [
      {
        name: 'Oak King Room',
        category: 'Guest room',
        description: 'A sample room description showing how a property can explain its layout and intended stay style.',
        bedConfiguration: '1 king bed',
        sizeSqm: 32,
        maxGuests: 2,
        view: 'Courtyard view (sample)',
        images: [IMAGES.hotelRoomSuiteCity],
        amenities: ['Rain shower', 'Work desk', 'Courtyard view']
      },
      {
        name: 'Terrace Corner Suite',
        category: 'Suite',
        description: 'A sample suite description with space for a lounge area and a private outdoor setting.',
        bedConfiguration: '1 king bed + lounge sofa',
        sizeSqm: 54,
        maxGuests: 3,
        view: 'Terrace view (sample)',
        images: [IMAGES.hotelRoomSuiteOrnate],
        amenities: ['Private balcony', 'Soaking tub', 'Lounge seating'],
        includedServices: ['Service details to be confirmed'],
        accessibilityFeatures: ['Accessibility details to be confirmed']
      }
    ],
    dining: [
      {
        name: 'Courtyard Dining Room',
        kind: 'Restaurant',
        cuisine: 'Cuisine details to be confirmed',
        style: 'All-day dining · Sample format',
        description: 'A demonstration venue showing where a property-specific dining story, menu link and reservation enquiry can appear.',
        hours: 'Opening hours to be confirmed',
        roomService: 'Room service availability to be confirmed',
        dietaryNotes: 'Dietary accommodation details to be confirmed',
        images: [IMAGES.hotelDiningRoom, IMAGES.hotelBreakfastTable]
      },
      {
        name: 'The Terrace Lounge',
        kind: 'Bar & lounge',
        cuisine: 'Food and beverage offering to be confirmed',
        style: 'Lounge · Sample format',
        description: 'A separate sample venue illustrates that restaurants and lounges can have distinct descriptions and details.',
        hours: 'Opening hours to be confirmed',
        roomService: 'Room service availability to be confirmed',
        dietaryNotes: 'Dietary accommodation details to be confirmed',
        images: [IMAGES.hotelCourtyardDining]
      }
    ],
    wellness: [
      {
        name: 'Pool & Movement Studio',
        kind: 'Leisure',
        description: 'Illustrative section only. The facility, access rules and operating information are not verified.',
        access: 'Availability and guest access to be confirmed',
        images: [IMAGES.hotelPoolCorfu]
      },
      {
        name: 'Wellness Treatment Rooms',
        kind: 'Wellness',
        description: 'A sample content slot for treatments, service descriptions and appointment enquiries.',
        access: 'Treatments, providers and opening hours to be confirmed',
        images: [IMAGES.hotelSpaMassage, IMAGES.hotelSpaBath]
      }
    ],
    eventVenues: [
      {
        name: 'Garden Meeting Salon',
        kind: 'Meeting room · Sample venue',
        description: 'An example event listing with configurable capacities and layouts. This is not a verified URJ venue.',
        areaSqm: 84,
        capacities: [
          { layout: 'Boardroom' },
          { layout: 'Theatre' },
          { layout: 'Banquet' }
        ],
        features: ['Audio-visual details to be confirmed', 'Catering options to be confirmed'],
        images: [IMAGES.hotelConferenceZanzibar, IMAGES.hotelBanquetHall]
      }
    ],
    services: [
      {
        name: 'Guest assistance',
        description: 'A property-specific service summary can describe how guests request help during a stay.',
        availability: 'Service hours and contact method to be confirmed',
        images: [IMAGES.hotelReceptionBell, IMAGES.hotelReceptionService]
      },
      {
        name: 'Airport transfers',
        description: 'A configurable service entry for transfer options where a property actually provides them.',
        availability: 'Availability, provider and charges to be confirmed'
      },
      {
        name: 'Room care',
        description: 'An illustrative service entry for housekeeping requests and room-care preferences.',
        availability: 'Frequency, operating hours and charges to be confirmed',
        images: [IMAGES.hotelHousekeeping, IMAGES.hotelGuestServiceTowels]
      }
    ],
    offers: [
      {
        name: 'Stay experience · Sample offer format',
        description: 'Illustrates how an accommodation offer can be presented without implying a current promotion.',
        inclusions: ['Inclusions to be confirmed'],
        eligibility: 'Eligibility to be confirmed',
        validity: 'Validity period to be confirmed',
        conditions: 'Terms and conditions to be confirmed',
        images: [IMAGES.hotelRoomSuiteCity]
      },
      {
        name: 'Dining experience · Sample offer format',
        description: 'A separate offer slot for a dining experience, shown without invented prices or discounts.',
        inclusions: ['Inclusions to be confirmed'],
        eligibility: 'Eligibility to be confirmed',
        validity: 'Validity period to be confirmed',
        conditions: 'Terms and conditions to be confirmed',
        images: [IMAGES.hotelCourtyardDining]
      }
    ],
    destination: [
      {
        name: 'Tema cityscape',
        kind: 'Regional reference · sample photography',
        description: 'An illustrative city view identified as Tema, Greater Accra. The fictional hotel’s address and proximity to this location are not established.',
        distance: 'Travel time from the sample property: not established',
        images: [IMAGES.ghanaTemaCityscape]
      },
      {
        name: 'Accra shoreline',
        kind: 'Regional reference · sample photography',
        description: 'An illustrative beach view identified as Accra, Ghana. It is not represented as a nearby attraction or hotel-arranged activity.',
        distance: 'Travel time from the sample property: not established',
        images: [IMAGES.ghanaAccraCoast]
      },
      {
        name: 'Takoradi market',
        kind: 'Regional reference · sample photography',
        description: 'An illustrative market view identified as Takoradi, Ghana. The fictional property’s connection to this location is not established.',
        distance: 'Travel time from the sample property: not established',
        images: [IMAGES.ghanaTakoradiMarket]
      }
    ]
  },
  {
    slug: 'harborview-hotel',
    name: 'Harborview Sanctuary',
    isDemo: true,
    locationLabel: 'Sample business quarter',
    summary: 'Quiet, sound-insulated rooms and private meeting salons for business and leisure travellers.',
    description:
      'Illustrates an executive-stay listing with clear room sizes, bed configurations and guest limits.',
    propertyCharacter:
      'A second sample property demonstrates that each hotel can have a different character and a different set of enabled content sections.',
    locationDescription:
      'Sample business quarter. The location, nearby destinations and transport information are illustrative and unverified.',
    architectureDescription:
      'This sample concept uses calm interiors and adaptable work areas to illustrate a business-oriented property story.',
    images: [IMAGES.hotelRoomSuiteCity, IMAGES.hotelRoomSuiteOrnate],
    highlights: ['Sound-insulated rooms', 'Private meeting rooms', 'Garment care on request', 'Quiet evening lounge'],
    checkInTime: '14:00',
    checkOutTime: '12:00',
    rooms: [
      {
        name: 'Studio Queen',
        category: 'Guest room',
        description: 'A compact sample room profile with core layout information and a clear amenity list.',
        bedConfiguration: '1 queen bed',
        sizeSqm: 28,
        maxGuests: 2,
        images: [IMAGES.hotelRoomSuiteCity],
        amenities: ['Walk-in shower', 'Blackout drapes']
      },
      {
        name: 'Executive Suite',
        category: 'Suite',
        description: 'A sample suite profile illustrating additional living space and a separate work area.',
        bedConfiguration: '1 super king bed',
        sizeSqm: 68,
        maxGuests: 4,
        images: [IMAGES.hotelRoomSuiteOrnate],
        amenities: ['Dining area', 'Guest powder room', 'Workspace']
      }
    ],
    eventVenues: [
      {
        name: 'Private Meeting Salon',
        kind: 'Meeting room · Sample venue',
        description: 'A sample meeting-room entry. Venue dimensions, layouts, capacity and equipment require confirmation.',
        capacities: [
          { layout: 'Boardroom' },
          { layout: 'Classroom' }
        ],
        features: ['Room configuration to be confirmed', 'Audio-visual equipment to be confirmed'],
        images: []
      }
    ],
    services: [
      {
        name: 'Garment care',
        description: 'A sample service slot demonstrating how a property can explain its guest-service options.',
        availability: 'Availability, turnaround and charges to be confirmed'
      }
    ]
  }
];

export const ARRANGEMENTS: { id: ApartmentArrangement; label: string }[] = [
  { id: 'short-term', label: 'Short-Term Stay' },
  { id: 'monthly-serviced', label: 'Monthly Serviced' },
  { id: 'long-term', label: 'Long-Term Lease' },
  { id: 'flexible', label: 'Flexible Arrangement' }
];

export const DEMO_APARTMENTS: DemoApartment[] = [
  {
    slug: 'skyline-residence',
    name: 'Skyline Residence',
    isDemo: true,
    locationLabel: 'Sample central district',
    locationDescription: 'This is a sample district label. No verified address, nearby destinations, or travel times are available.',
    arrangement: 'flexible',
    arrangementDescription: 'An illustrative filter category only. Whether this rental arrangement is offered, and its terms, are not confirmed.',
    furnishing: 'Fully furnished',
    bedrooms: 2,
    bathrooms: 2,
    areaSqm: 138,
    utilitiesIncluded: true,
    summary: 'Two-bedroom city-residence concept with generous glazing, a stone-toned kitchen island and an open dining zone.',
    propertyCharacter: 'A sample city-residence direction built around daylight, a generous living area, and a distinct dining space.',
    layoutDescription: 'Illustrative two-bedroom layout concept. No verified floor plan, room measurements, or bed configuration has been supplied.',
    images: [
      IMAGES.apartmentDemoSkylineLiving,
      IMAGES.apartmentDemoSkylineKitchen,
      IMAGES.apartmentDemoSkylineBedroom,
      IMAGES.apartmentDemoSkylineBuilding
    ],
    spaces: [
      {
        name: 'Living area',
        description: 'A contemporary lounge reference; actual room dimensions, furnishing, and outlook are not verified.',
        image: IMAGES.apartmentDemoSkylineLiving
      },
      {
        name: 'Kitchen',
        description: 'An example of how kitchen finishes could be presented. Appliances and fittings are not confirmed.',
        image: IMAGES.apartmentDemoSkylineKitchen
      },
      {
        name: 'Bedroom',
        description: 'A bedroom styling reference only. Bed size, storage, and room configuration require confirmation.',
        image: IMAGES.apartmentDemoSkylineBedroom
      },
      {
        name: 'Building exterior',
        description: 'Illustrative architecture photography, not a verified image of this residence or its building.',
        image: IMAGES.apartmentDemoSkylineBuilding
      }
    ],
    amenities: ['Full kitchen', 'In-unit washing machine', 'Dining area', 'Private balcony'],
    facilities: [
      { name: 'Building access', description: 'Entry, security, and visitor arrangements: to be confirmed.' },
      { name: 'Parking', description: 'Availability, allocation, and any charges: to be confirmed.' },
      { name: 'Shared spaces', description: 'Whether any resident facilities are available: to be confirmed.' }
    ],
    services: [
      { name: 'Maintenance', description: 'Support contact, response process, and service hours: to be confirmed.' },
      { name: 'Housekeeping', description: 'Whether offered, frequency, and charges: to be confirmed.' }
    ],
    policyNotes: [
      { label: 'Availability and rate', value: 'To be confirmed' },
      { label: 'Minimum stay and deposit', value: 'To be confirmed' },
      { label: 'Utility charges', value: 'To be confirmed' },
      { label: 'Occupancy and visitors', value: 'To be confirmed' },
      { label: 'Pets, cancellation, and access', value: 'To be confirmed' }
    ]
  },
  {
    slug: 'oak-loft',
    name: 'Atelier Oak Loft',
    isDemo: true,
    locationLabel: 'Sample cultural quarter',
    locationDescription: 'This is a sample district label. No verified address, nearby destinations, or travel times are available.',
    arrangement: 'monthly-serviced',
    arrangementDescription: 'An illustrative filter category only. Whether this rental arrangement is offered, and its terms, are not confirmed.',
    furnishing: 'Fully furnished',
    bedrooms: 1,
    bathrooms: 1.5,
    areaSqm: 86,
    utilitiesIncluded: true,
    summary: 'One-bedroom loft concept pairing warm cabinetry, a stone-toned island and a quiet study corner.',
    propertyCharacter: 'A compact, studio-led residence concept with an expressive living space and a quiet place to work.',
    layoutDescription: 'Illustrative one-bedroom loft concept. The actual floor plan, room dimensions, and bathroom configuration have not been supplied.',
    images: [IMAGES.apartmentDemoLoftLiving, IMAGES.apartmentDemoLoftKitchen, IMAGES.apartmentDemoLoftBathroom],
    spaces: [
      {
        name: 'Living and dining',
        description: 'A loft-style interior reference with an open-plan feel; the actual floor plan is not verified.',
        image: IMAGES.apartmentDemoLoftLiving
      },
      {
        name: 'Kitchen',
        description: 'A compact kitchen reference. Equipment, storage, and included appliances require confirmation.',
        image: IMAGES.apartmentDemoLoftKitchen
      },
      {
        name: 'Bathroom',
        description: 'An example bathroom image only. Fixtures, access, and configuration are not confirmed.',
        image: IMAGES.apartmentDemoLoftBathroom
      }
    ],
    amenities: ['Kitchen area', 'Study space', 'Housekeeping option', 'Steel-framed glazing'],
    facilities: [
      { name: 'Building access', description: 'Entry, security, and visitor arrangements: to be confirmed.' },
      { name: 'Parking', description: 'Availability, allocation, and any charges: to be confirmed.' },
      { name: 'Shared spaces', description: 'Whether any resident facilities are available: to be confirmed.' }
    ],
    services: [
      { name: 'Housekeeping', description: 'Whether offered, frequency, and charges: to be confirmed.' },
      { name: 'Maintenance', description: 'Support contact, response process, and service hours: to be confirmed.' }
    ],
    policyNotes: [
      { label: 'Availability and rate', value: 'To be confirmed' },
      { label: 'Minimum stay and deposit', value: 'To be confirmed' },
      { label: 'Utility charges', value: 'To be confirmed' },
      { label: 'Occupancy and visitors', value: 'To be confirmed' },
      { label: 'Pets, cancellation, and access', value: 'To be confirmed' }
    ]
  },
  {
    slug: 'garden-residence',
    name: 'Garden Courtyard Residence',
    isDemo: true,
    locationLabel: 'Sample residential avenue',
    locationDescription: 'This is a sample street description. No verified address, nearby destinations, or travel times are available.',
    arrangement: 'long-term',
    arrangementDescription: 'An illustrative filter category only. Whether this rental arrangement is offered, and its terms, are not confirmed.',
    furnishing: 'Semi-furnished',
    bedrooms: 3,
    bathrooms: 3,
    areaSqm: 185,
    utilitiesIncluded: false,
    summary: 'Three-bedroom family-scale concept with connected living space, a utility room and an outdoor-space idea.',
    propertyCharacter: 'A roomier family-scale residence concept shaped around a shared living area and a calmer outdoor edge.',
    layoutDescription: 'Illustrative three-bedroom layout concept. No verified floor plan, room measurements, or bed configuration has been supplied.',
    images: [IMAGES.apartmentDemoGardenLiving, IMAGES.apartmentDemoGardenKitchen, IMAGES.apartmentDemoGardenPatio],
    spaces: [
      {
        name: 'Living and dining',
        description: 'A warm living and dining reference. The photograph is illustrative and does not depict a verified URJ residence.',
        image: IMAGES.apartmentDemoGardenLiving
      },
      {
        name: 'Kitchen',
        description: 'A contemporary kitchen reference. The room, appliances, and fittings have not been verified.',
        image: IMAGES.apartmentDemoGardenKitchen
      },
      {
        name: 'Outdoor space',
        description: 'A patio reference only. Whether this residence has private or shared outdoor space is to be confirmed.',
        image: IMAGES.apartmentDemoGardenPatio
      }
    ],
    amenities: ['Courtyard access', 'Utility room', 'Covered parking', 'Furnishing options'],
    facilities: [
      { name: 'Outdoor space', description: 'Private or shared access, availability, and maintenance: to be confirmed.' },
      { name: 'Parking', description: 'Availability, allocation, and any charges: to be confirmed.' },
      { name: 'Building access', description: 'Entry, security, and visitor arrangements: to be confirmed.' }
    ],
    services: [
      { name: 'Maintenance', description: 'Support contact, response process, and service hours: to be confirmed.' },
      { name: 'Housekeeping', description: 'Whether offered, frequency, and charges: to be confirmed.' }
    ],
    policyNotes: [
      { label: 'Availability and rate', value: 'To be confirmed' },
      { label: 'Minimum stay and deposit', value: 'To be confirmed' },
      { label: 'Utility charges', value: 'To be confirmed' },
      { label: 'Occupancy and visitors', value: 'To be confirmed' },
      { label: 'Pets, cancellation, and access', value: 'To be confirmed' }
    ]
  }
];
