import { z } from 'zod';
import { atLeastOne, atLeastOneMessage, capacity, listingFields, shortList, sortOrder } from './staySchemas.js';
import { nullableOptionalText } from './storeOpsSchemas.js';

/* Request rules for hotels and their accommodation categories. */

const hotelFields = listingFields('Hotel');

/** A new hotel is always a draft; publishing is a separate step. */
export const createHotelBody = z.object(hotelFields);
export const updateHotelBody = z
  .object({ ...hotelFields, name: hotelFields.name.optional(), slug: hotelFields.slug.optional(), isPublished: z.boolean().optional() })
  .refine(atLeastOne, atLeastOneMessage);

const roomTypeFields = {
  name: z.string().trim().min(2, 'Category name is required.').max(120, 'Category name is too long.'),
  description: nullableOptionalText(1000),
  maxGuests: capacity.optional(),
  features: shortList(30, 'feature').optional(),
  sortOrder: sortOrder.optional(),
  isActive: z.boolean().optional()
};

export const createRoomTypeBody = z.object(roomTypeFields);
export const updateRoomTypeBody = z.object({ ...roomTypeFields, name: roomTypeFields.name.optional() }).refine(atLeastOne, atLeastOneMessage);

export const roomTypeParams = z.object({ id: z.uuid(), roomTypeId: z.uuid() });

export type CreateHotelBody = z.infer<typeof createHotelBody>;
export type UpdateHotelBody = z.infer<typeof updateHotelBody>;
export type CreateRoomTypeBody = z.infer<typeof createRoomTypeBody>;
export type UpdateRoomTypeBody = z.infer<typeof updateRoomTypeBody>;
