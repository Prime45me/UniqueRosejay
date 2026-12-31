import { z } from 'zod';
import { checkStayDates, listingSlug, stayRequestFields } from '../stays/schemas.js';

export const createReservationBody = z
  .object({
    ...stayRequestFields,
    hotelSlug: listingSlug,
    /** Left out when the guest has no preference. */
    roomTypeId: z.uuid('Choose an accommodation option').optional()
  })
  .superRefine(checkStayDates);
export type CreateReservationBody = z.infer<typeof createReservationBody>;
