import { z } from 'zod';

/*
 * Active national and regional currencies from ISO 4217 List One (SIX, published 2026-09-17).
 *
 * Left out on purpose, because nothing can be priced in them: fund codes (CHE, USN, ...), metals (XAU, ...),
 * bond and accounting units (XBA, XDR, XUA, ...), and the testing / no-currency codes (XTS, XXX).
 * Withdrawn codes such as GHC (replaced by GHS in 2007) are not valid either.
 *
 * The `currencies` table created by migration 0007 holds the same list; a test keeps the two identical.
 * To add a code, change this list and add a new migration that inserts it.
 */
const CODES =
  'AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BHD BIF BMD BND BOB BRL BSD BTN ' +
  'BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB ' +
  'EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ' +
  'ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD ' +
  'MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR ' +
  'PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE ' +
  'SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU ' +
  'UZS VED VES VND VUV WST XAF XCD XCG XOF XPF YER ZAR ZMW ZWG';

export const ISO_CURRENCY_CODES: ReadonlySet<string> = new Set(CODES.split(' '));

/** True only for an already normalized (upper-case, trimmed) current code. */
export const isIsoCurrency = (code: string) => ISO_CURRENCY_CODES.has(code);

/** Trims, upper-cases and checks a currency code at an API boundary. */
export const currencySchema = z
  .string({ error: 'Enter a currency code, for example GHS or USD.' })
  .trim()
  .toUpperCase()
  .superRefine((code, ctx) => {
    if (code === '') {
      ctx.addIssue({ code: 'custom', message: 'Enter a currency code, for example GHS or USD.' });
    } else if (!/^[A-Z]{3}$/.test(code)) {
      ctx.addIssue({ code: 'custom', message: 'Use a 3-letter ISO 4217 currency code, for example GHS or USD.' });
    } else if (code === 'GHC') {
      ctx.addIssue({ code: 'custom', message: 'GHC is no longer a valid currency code. Use GHS for the Ghanaian cedi.' });
    } else if (!isIsoCurrency(code)) {
      ctx.addIssue({ code: 'custom', message: `${code} is not a current ISO 4217 currency code. Use a code such as GHS or USD.` });
    }
  });
