import { z } from 'zod';
import { calendarDate } from '../stays/schemas.js';
import { nullableOptionalText, safeImageSrcSchema, slugSchema } from './storeOpsSchemas.js';

/* Request rules shared by the Hotels and Apartments administration. */

/** A list of short lines, such as facilities. Repeats are refused, ignoring capitals. */
export const shortList = (max: number, what: string) =>
  z
    .array(z.string().trim().min(1, `Remove the empty ${what}.`).max(120, `Each ${what} must be 120 characters or fewer.`))
    .max(max, `A maximum of ${max} entries is allowed.`)
    .refine((items) => new Set(items.map((item) => item.toLowerCase())).size === items.length, `The same ${what} is listed twice.`);

export const sortOrder = z.number().int().min(0).max(9999);
/** Null while the capacity is not confirmed. */
export const capacity = z.number().int().min(1, 'Capacity must be at least 1.').max(50, 'Capacity must be 50 or fewer.').nullable();
export const atLeastOne = (data: Record<string, unknown>) => Object.values(data).some((value) => value !== undefined);
export const atLeastOneMessage = { message: 'Provide at least one field to update.' };

/** What every hotel and apartment listing records. /<division>/reservations is the page that shows a guest their request. */
export const listingFields = (label: 'Hotel' | 'Apartment') => ({
  name: z.string().trim().min(2, `${label} name is required.`).max(160, `${label} name is too long.`),
  slug: slugSchema.refine((slug) => slug !== 'reservations', `This address is used by ${label === 'Hotel' ? 'a Hotels' : 'an Apartments'} page. Choose another slug.`),
  location: nullableOptionalText(200),
  summary: nullableOptionalText(400),
  description: nullableOptionalText(5000),
  facilities: shortList(40, 'facility').optional(),
  sortOrder: sortOrder.optional()
});

const altText = z.string().trim().min(1, 'Image alt text is required.').max(300);

export const uploadStayImageQuery = z.object({
  alt: altText,
  /** Illustrative unless the administrator states that the photograph shows the property. */
  isIllustrative: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true')
});
export const addStayImageBody = z.object({
  src: safeImageSrcSchema,
  alt: altText,
  width: z.number().int().min(1).max(10000).default(1200),
  height: z.number().int().min(1).max(10000).default(900),
  isIllustrative: z.boolean().default(true)
});
export const updateStayImageBody = z.object({ alt: altText.optional(), isIllustrative: z.boolean().optional() }).refine(atLeastOne, atLeastOneMessage);

export const RESERVATION_STATUSES = ['REQUESTED', 'IN_REVIEW', 'CONFIRMED', 'DECLINED', 'CANCELLED'] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

const listFields = {
  q: z.string().trim().max(120).optional(),
  status: z.enum(['all', 'open', ...RESERVATION_STATUSES]).default('all'),
  /** Stay dates: requests whose stay touches this period. */
  from: calendarDate.optional(),
  to: calendarDate.optional(),
  page: z.coerce.number().int().min(1).max(500).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(15)
};
const datesInOrder = (value: { from?: string; to?: string }) => !value.from || !value.to || value.from <= value.to;
const datesInOrderMessage = { path: ['to'], message: 'The end date must not be before the start date' };

export const hotelReservationListQuery = z.object({ ...listFields, hotelId: z.uuid().optional() }).refine(datesInOrder, datesInOrderMessage);
export const apartmentReservationListQuery = z.object({ ...listFields, apartmentId: z.uuid().optional() }).refine(datesInOrder, datesInOrderMessage);

export const updateReservationBody = z
  .object({
    status: z.enum(RESERVATION_STATUSES).optional(),
    note: z.string().trim().max(2000, 'The note must be 2000 characters or fewer').optional(),
    internalNotes: z.string().trim().max(4000, 'Internal notes must be 4000 characters or fewer').nullable().optional()
  })
  .refine((value) => value.status !== undefined || value.internalNotes !== undefined, { message: 'Provide a status or internal notes' });

export type UploadStayImageQuery = z.infer<typeof uploadStayImageQuery>;
export type AddStayImageBody = z.infer<typeof addStayImageBody>;
export type UpdateStayImageBody = z.infer<typeof updateStayImageBody>;
export type ReservationListQuery = z.infer<typeof hotelReservationListQuery> & z.infer<typeof apartmentReservationListQuery>;
export type UpdateReservationBody = z.infer<typeof updateReservationBody>;
