import { z } from 'zod';

/* Request rules shared by Hotels and Apartments. */

export const listingSlug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Invalid slug').max(120);
export const listingSlugParams = z.object({ slug: listingSlug });

/** A real calendar day: 2027-02-30 is refused, not moved into March. */
export const calendarDate = z.iso.date('Enter a valid date');

const DAY_MS = 24 * 60 * 60 * 1000;
export const utcToday = () => new Date().toISOString().slice(0, 10);

/* Technical limits that catch typing mistakes. They are not URJ booking rules, which are not decided. */
export const MAX_GUESTS = 50;
const MAX_NIGHTS = 365;
const MAX_DAYS_AHEAD = 730;

/** Every field of a stay request except which hotel or apartment it is for. */
export const stayRequestFields = {
  idempotencyKey: z.uuid(),
  checkIn: calendarDate,
  checkOut: calendarDate,
  guests: z.number('Enter the number of guests').int('Enter a whole number of guests').min(1, 'At least one guest is needed').max(MAX_GUESTS, `Enter ${MAX_GUESTS} guests or fewer`),
  contact: z.object({
    name: z.string().trim().min(1, 'Enter your full name').max(160, 'Name is too long'),
    email: z.email('Enter a valid email address').max(254, 'Email is too long'),
    phone: z
      .string()
      .trim()
      .min(5, 'Enter a phone number')
      .max(40, 'Phone number is too long')
      .regex(/^(?=(?:\D*\d){5})[+()\d\s.-]+$/, 'Use digits, spaces and + ( ) - only')
  }),
  specialRequests: z
    .string()
    .trim()
    .max(2000, 'Additional requests must be 2000 characters or fewer')
    .optional()
    .transform((value) => value || undefined),
  /** Hidden field: people never fill it. */
  website: z.string().max(0, 'Invalid submission').optional()
};

export interface StayRequestBody {
  idempotencyKey: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  contact: { name: string; email: string; phone: string };
  specialRequests?: string;
}

export function checkStayDates(value: { checkIn: string; checkOut: string }, ctx: z.RefinementCtx) {
  const issue = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
  const today = Date.parse(utcToday());
  const checkIn = Date.parse(value.checkIn);
  const nights = (Date.parse(value.checkOut) - checkIn) / DAY_MS;
  if (checkIn < today) issue('checkIn', 'Check-in cannot be in the past');
  else if (checkIn > today + MAX_DAYS_AHEAD * DAY_MS) issue('checkIn', 'Choose a check-in date within the next two years');
  if (nights < 1) issue('checkOut', 'Check-out must be after check-in');
  else if (nights > MAX_NIGHTS) issue('checkOut', 'Choose a stay of one year or less');
}
