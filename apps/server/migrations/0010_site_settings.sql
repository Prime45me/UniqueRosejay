-- 0010_site_settings.sql - Settings that a super administrator can change in the admin workspace.
-- Additive only: no existing table is changed. Follows 0009_apartments.sql.
--
-- One row. Contact details start empty, because only URJ can supply them.

CREATE TABLE site_settings (
  id                           boolean PRIMARY KEY DEFAULT true CHECK (id),
  -- Shown to the public on the website. NULL is not shown.
  contact_email                text CHECK (contact_email IS NULL OR length(contact_email) BETWEEN 3 AND 254),
  contact_phone                text CHECK (contact_phone IS NULL OR length(contact_phone) BETWEEN 5 AND 40),
  contact_whatsapp             text CHECK (contact_whatsapp IS NULL OR length(contact_whatsapp) BETWEEN 5 AND 40),
  contact_address              text CHECK (contact_address IS NULL OR length(contact_address) BETWEEN 5 AND 300),
  -- Where staff alerts will go once email delivery exists. Never public.
  staff_alert_email            text CHECK (staff_alert_email IS NULL OR length(staff_alert_email) BETWEEN 3 AND 254),
  -- NULL follows HOTEL_RESERVATIONS_ENABLED / APARTMENT_RESERVATIONS_ENABLED, which are closed by default.
  hotel_reservations_open      boolean,
  apartment_reservations_open  boolean,
  -- Suggested for new products. Existing prices are never converted.
  primary_currency             char(3) NOT NULL DEFAULT 'GHS' REFERENCES currencies (code),
  low_stock_threshold          integer NOT NULL DEFAULT 3 CHECK (low_stock_threshold BETWEEN 1 AND 999),
  updated_at                   timestamptz NOT NULL DEFAULT now()
);

INSERT INTO site_settings DEFAULT VALUES;
CREATE TRIGGER site_settings_updated_at BEFORE UPDATE ON site_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
