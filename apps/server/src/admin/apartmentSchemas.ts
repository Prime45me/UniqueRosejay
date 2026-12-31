import { z } from 'zod';
import { atLeastOne, atLeastOneMessage, capacity, listingFields } from './staySchemas.js';
import { nullableOptionalText } from './storeOpsSchemas.js';

/* Request rules for apartments. Null means that URJ has not verified the detail yet. */

const roomCount = (what: string) => z.number().int(`Enter a whole number of ${what}.`).min(0).max(50, `Enter 50 ${what} or fewer.`).nullable();

const apartmentFields = {
  ...listingFields('Apartment'),
  apartmentType: nullableOptionalText(80),
  /** Zero describes a studio. */
  bedrooms: roomCount('bedrooms').optional(),
  bathrooms: roomCount('bathrooms').optional(),
  maxGuests: capacity.optional(),
  otherDetails: nullableOptionalText(3000)
};

/** A new apartment is always a draft; publishing is a separate step. */
export const createApartmentBody = z.object(apartmentFields);
export const updateApartmentBody = z
  .object({ ...apartmentFields, name: apartmentFields.name.optional(), slug: apartmentFields.slug.optional(), isPublished: z.boolean().optional() })
  .refine(atLeastOne, atLeastOneMessage);

export type CreateApartmentBody = z.infer<typeof createApartmentBody>;
export type UpdateApartmentBody = z.infer<typeof updateApartmentBody>;
