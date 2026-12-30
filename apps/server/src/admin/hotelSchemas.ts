import { z } from 'zod';
import { calendarDate } from '../hotels/schemas.js';
import { nullableOptionalText, safeImageSrcSchema, slugSchema } from './storeOpsSchemas.js';

/* Request rules for /api/admin/hotels and /api/admin/hotel-reservations. */

/** /hotels/reservations is the page that shows a guest their request. */
const hotelSlugSchema = slugSchema.refine((slug) => slug !== 'reservations', 'This address is used by a Hotels page. Choose another slug.');

/** A list of short lines, such as facilities. Repeats are refused, ignoring capitals. */
const shortList = (max: number, what: string) =>
  z
    .array(z.string().trim().min(1, `Remove the empty ${what}.`).max(120, `Each ${what} must be 120 characters or fewer.`))
    .max(max, `A maximum of ${max} entries is allowed.`)
    .refine((items) => new Set(items.map((item) => item.toLowerCase())).size === items.length, `The same ${what} is listed twice.`);

const sortOrder = z.number().int().min(0).max(9999);
const atLeastOne = (data: Record<string, unknown>) => Object.values(data).some((value) => value !== undefined);
const atLeastOneMessage = { message: 'Provide at least one field to update.' };

const hotelFields = {
  name: z.string().trim().min(2, 'Hotel name is required.').max(160, 'Hotel name is too long.'),
  slug: hotelSlugSchema,
  location: nullableOptionalText(200),
  summary: nullableOptionalText(400),
  description: nullableOptionalText(5000),
  facilities: shortList(40, 'facility').optional(),
  sortOrder: sortOrder.optional()
};

/** A new hotel is always a draft; publishing is a separate step. */
export const createHotelBody = z.object(hotelFields);
export const updateHotelBody = z
  .object({ ...hotelFields, name: hotelFields.name.optional(), slug: hotelFields.slug.optional(), isPublished: z.boolean().optional() })
  .refine(atLeastOne, atLeastOneMessage);

const roomTypeFields = {
  name: z.string().trim().min(2, 'Category name is required.').max(120, 'Category name is too long.'),
  description: nullableOptionalText(1000),
  /** Null while the capacity is not confirmed. */
  maxGuests: z.number().int().min(1, 'Capacity must be at least 1.').max(50, 'Capacity must be 50 or fewer.').nullable().optional(),
  features: shortList(30, 'feature').optional(),
  sortOrder: sortOrder.optional(),
  isActive: z.boolean().optional()
};

export const createRoomTypeBody = z.object(roomTypeFields);
export const updateRoomTypeBody = z.object({ ...roomTypeFields, name: roomTypeFields.name.optional() }).refine(atLeastOne, atLeastOneMessage);

export const roomTypeParams = z.object({ id: z.uuid(), roomTypeId: z.uuid() });

const altText = z.string().trim().min(1, 'Image alt text is required.').max(300);

export const uploadHotelImageQuery = z.object({
  alt: altText,
  /** Illustrative unless the administrator states that the photograph shows this hotel. */
  isIllustrative: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true')
});
export const addHotelImageBody = z.object({
  src: safeImageSrcSchema,
  alt: altText,
  width: z.number().int().min(1).max(10000).default(1200),
  height: z.number().int().min(1).max(10000).default(900),
  isIllustrative: z.boolean().default(true)
});
export const updateHotelImageBody = z.object({ alt: altText.optional(), isIllustrative: z.boolean().optional() }).refine(atLeastOne, atLeastOneMessage);

export const RESERVATION_STATUSES = ['REQUESTED', 'IN_REVIEW', 'CONFIRMED', 'DECLINED', 'CANCELLED'] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

export const reservationListQuery = z
  .object({
    q: z.string().trim().max(120).optional(),
    status: z.enum(['all', 'open', ...RESERVATION_STATUSES]).default('all'),
    hotelId: z.uuid().optional(),
    /** Stay dates: requests whose stay touches this period. */
    from: calendarDate.optional(),
    to: calendarDate.optional(),
    page: z.coerce.number().int().min(1).max(500).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(15)
  })
  .refine((value) => !value.from || !value.to || value.from <= value.to, { path: ['to'], message: 'The end date must not be before the start date' });

export const updateReservationBody = z
  .object({
    status: z.enum(RESERVATION_STATUSES).optional(),
    note: z.string().trim().max(2000, 'The note must be 2000 characters or fewer').optional(),
    internalNotes: z.string().trim().max(4000, 'Internal notes must be 4000 characters or fewer').nullable().optional()
  })
  .refine((value) => value.status !== undefined || value.internalNotes !== undefined, { message: 'Provide a status or internal notes' });

export type CreateHotelBody = z.infer<typeof createHotelBody>;
export type UpdateHotelBody = z.infer<typeof updateHotelBody>;
export type CreateRoomTypeBody = z.infer<typeof createRoomTypeBody>;
export type UpdateRoomTypeBody = z.infer<typeof updateRoomTypeBody>;
export type UploadHotelImageQuery = z.infer<typeof uploadHotelImageQuery>;
export type AddHotelImageBody = z.infer<typeof addHotelImageBody>;
export type UpdateHotelImageBody = z.infer<typeof updateHotelImageBody>;
export type ReservationListQuery = z.infer<typeof reservationListQuery>;
export type UpdateReservationBody = z.infer<typeof updateReservationBody>;
