import { z } from 'zod';
import { checkStayDates, listingSlug, stayRequestFields } from '../stays/schemas.js';

export const createApartmentReservationBody = z.object({ ...stayRequestFields, apartmentSlug: listingSlug }).superRefine(checkStayDates);
export type CreateApartmentReservationBody = z.infer<typeof createApartmentReservationBody>;
