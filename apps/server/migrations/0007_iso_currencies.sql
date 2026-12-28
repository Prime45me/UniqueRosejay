-- 0007_iso_currencies.sql — ISO 4217 currency validation (Phase 3E).
-- Forward-only and purely additive. No existing row is read, changed or rejected.
--
-- Same list as apps/server/src/lib/currency.ts: active currencies from ISO 4217 List One (published
-- 2026-09-17), without fund, metal, accounting-unit, testing and no-currency codes.

CREATE TABLE currencies (
  code char(3) PRIMARY KEY CHECK (code ~ '^[A-Z]{3}$')
);

INSERT INTO currencies (code) VALUES
  ('AED'), ('AFN'), ('ALL'), ('AMD'), ('AOA'), ('ARS'), ('AUD'), ('AWG'), ('AZN'), ('BAM'), ('BBD'), ('BDT'),
  ('BHD'), ('BIF'), ('BMD'), ('BND'), ('BOB'), ('BRL'), ('BSD'), ('BTN'), ('BWP'), ('BYN'), ('BZD'), ('CAD'),
  ('CDF'), ('CHF'), ('CLP'), ('CNY'), ('COP'), ('CRC'), ('CUP'), ('CVE'), ('CZK'), ('DJF'), ('DKK'), ('DOP'),
  ('DZD'), ('EGP'), ('ERN'), ('ETB'), ('EUR'), ('FJD'), ('FKP'), ('GBP'), ('GEL'), ('GHS'), ('GIP'), ('GMD'),
  ('GNF'), ('GTQ'), ('GYD'), ('HKD'), ('HNL'), ('HTG'), ('HUF'), ('IDR'), ('ILS'), ('INR'), ('IQD'), ('IRR'),
  ('ISK'), ('JMD'), ('JOD'), ('JPY'), ('KES'), ('KGS'), ('KHR'), ('KMF'), ('KPW'), ('KRW'), ('KWD'), ('KYD'),
  ('KZT'), ('LAK'), ('LBP'), ('LKR'), ('LRD'), ('LSL'), ('LYD'), ('MAD'), ('MDL'), ('MGA'), ('MKD'), ('MMK'),
  ('MNT'), ('MOP'), ('MRU'), ('MUR'), ('MVR'), ('MWK'), ('MXN'), ('MYR'), ('MZN'), ('NAD'), ('NGN'), ('NIO'),
  ('NOK'), ('NPR'), ('NZD'), ('OMR'), ('PAB'), ('PEN'), ('PGK'), ('PHP'), ('PKR'), ('PLN'), ('PYG'), ('QAR'),
  ('RON'), ('RSD'), ('RUB'), ('RWF'), ('SAR'), ('SBD'), ('SCR'), ('SDG'), ('SEK'), ('SGD'), ('SHP'), ('SLE'),
  ('SOS'), ('SRD'), ('SSP'), ('STN'), ('SVC'), ('SYP'), ('SZL'), ('THB'), ('TJS'), ('TMT'), ('TND'), ('TOP'),
  ('TRY'), ('TTD'), ('TWD'), ('TZS'), ('UAH'), ('UGX'), ('USD'), ('UYU'), ('UZS'), ('VED'), ('VES'), ('VND'),
  ('VUV'), ('WST'), ('XAF'), ('XCD'), ('XCG'), ('XOF'), ('XPF'), ('YER'), ('ZAR'), ('ZMW'), ('ZWG');

-- NOT VALID: new rows, and updates that change the currency, are checked from now on. Rows already stored
-- are left as they are, and can still be edited or archived as long as their currency is not changed.
-- Once any invalid legacy value has been corrected by the business, a later migration can run
--   ALTER TABLE ... VALIDATE CONSTRAINT ...;
ALTER TABLE products
  ADD CONSTRAINT products_currency_iso_fkey FOREIGN KEY (currency) REFERENCES currencies (code) NOT VALID;
ALTER TABLE orders
  ADD CONSTRAINT orders_currency_iso_fkey FOREIGN KEY (currency) REFERENCES currencies (code) NOT VALID;
ALTER TABLE order_items
  ADD CONSTRAINT order_items_currency_iso_fkey FOREIGN KEY (currency) REFERENCES currencies (code) NOT VALID;
