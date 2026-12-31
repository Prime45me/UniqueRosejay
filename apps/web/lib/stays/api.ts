import { DIVISIONS } from '@/lib/stays/division';
import type { StayDivision, StayRequest } from '@/lib/stays/types';
import { apiGet, StoreApiError } from '@/lib/store/api';

/** A reservation request, or null. Only the browser that made it holds its access cookie. */
export async function getStayRequest<T extends StayRequest>(division: StayDivision, reference: string): Promise<T | null> {
  if (!/^URJ-[HA]R-[A-Z0-9]{8}$/.test(reference)) return null;
  try {
    return (await apiGet<T>(`${DIVISIONS[division].api}/${reference}`, { forwardCookies: [`urj_stay_${reference}`] })).data;
  } catch (error) {
    if (error instanceof StoreApiError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
}
