import { DISPLAY_LOCALE } from '@/lib/site';

/** Shown on any photograph URJ has not confirmed as the hotel itself. */
export const ILLUSTRATIVE_LABEL = 'Illustrative image';

/** A stay date is a calendar day at the hotel, so it is never shifted into the reader's time zone. */
export function formatStayDate(date: string, locale = DISPLAY_LOCALE) {
  return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(date));
}

export function countNights(checkIn: string, checkOut: string) {
  const nights = Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86_400_000);
  return Number.isFinite(nights) ? nights : 0;
}

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
