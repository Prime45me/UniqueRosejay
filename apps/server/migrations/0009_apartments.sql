-- 0009_apartments.sql - Apartments: listings, photographs and reservation requests (Phase 4B).
-- Additive only: no existing table is changed. Follows 0008_hotels.sql.
--
-- There are deliberately no columns for prices, deposits, tenancy terms or availability. URJ has not supplied
-- them, so a reservation is a REQUEST that staff answer; nothing here holds or lets an apartment.

CREATE TABLE apartments (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug            text NOT NULL UNIQUE
                  CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug) <= 120 AND slug <> 'reservations'),
  name            text NOT NULL CHECK (length(name) BETWEEN 2 AND 160),
  location        text CHECK (location IS NULL OR length(location) BETWEEN 1 AND 200),
  summary         text CHECK (summary IS NULL OR length(summary) BETWEEN 1 AND 400),
  description     text CHECK (description IS NULL OR length(description) BETWEEN 1 AND 5000),
  -- NULL means not verified yet. Zero bedrooms describes a studio.
  apartment_type  text CHECK (apartment_type IS NULL OR length(apartment_type) BETWEEN 1 AND 80),
  bedrooms        integer CHECK (bedrooms IS NULL OR bedrooms BETWEEN 0 AND 50),
  bathrooms       integer CHECK (bathrooms IS NULL OR bathrooms BETWEEN 0 AND 50),
  max_guests      integer CHECK (max_guests IS NULL OR max_guests BETWEEN 1 AND 50),
  facilities      text[] NOT NULL DEFAULT '{}' CHECK (cardinality(facilities) <= 40),
  other_details   text CHECK (other_details IS NULL OR length(other_details) BETWEEN 1 AND 3000),
  is_published    boolean NOT NULL DEFAULT false,
  sort_order      integer NOT NULL DEFAULT 0 CHECK (sort_order BETWEEN 0 AND 9999),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  -- A page without these details cannot be shown to customers.
  CONSTRAINT apartments_published_complete_check
    CHECK (NOT is_published OR (location IS NOT NULL AND summary IS NOT NULL AND description IS NOT NULL))
);

CREATE INDEX apartments_published_idx ON apartments (sort_order, name) WHERE is_published;
CREATE TRIGGER apartments_updated_at BEFORE UPDATE ON apartments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE apartment_images (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  apartment_id     uuid NOT NULL REFERENCES apartments (id) ON DELETE RESTRICT,
  src              text NOT NULL CHECK (length(src) BETWEEN 1 AND 500),
  alt              text NOT NULL CHECK (length(alt) BETWEEN 1 AND 300),
  width            integer NOT NULL CHECK (width > 0),
  height           integer NOT NULL CHECK (height > 0),
  -- True until an administrator states that the photograph shows this apartment.
  is_illustrative  boolean NOT NULL DEFAULT true,
  sort_order       integer NOT NULL DEFAULT 0 CHECK (sort_order BETWEEN 0 AND 999),
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX apartment_images_apartment_idx ON apartment_images (apartment_id, sort_order, id);
CREATE INDEX apartment_images_src_idx ON apartment_images (src);

CREATE TABLE apartment_reservations (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference          text NOT NULL UNIQUE CHECK (reference ~ '^URJ-AR-[A-Z0-9]{8}$'),
  access_token_hash  text NOT NULL,
  idempotency_key    uuid NOT NULL UNIQUE,
  apartment_id       uuid NOT NULL REFERENCES apartments (id) ON DELETE RESTRICT,
  -- What the guest saw when asking; later edits to the apartment do not rewrite a request.
  apartment_name     text NOT NULL,
  check_in           date NOT NULL,
  check_out          date NOT NULL,
  guests             integer NOT NULL CHECK (guests BETWEEN 1 AND 50),
  guest_name         text NOT NULL CHECK (length(guest_name) BETWEEN 1 AND 160),
  guest_email        text NOT NULL CHECK (length(guest_email) BETWEEN 3 AND 254),
  guest_phone        text NOT NULL CHECK (length(guest_phone) BETWEEN 5 AND 40),
  special_requests   text CHECK (special_requests IS NULL OR length(special_requests) <= 2000),
  status             text NOT NULL DEFAULT 'REQUESTED'
                     CHECK (status IN ('REQUESTED', 'IN_REVIEW', 'CONFIRMED', 'DECLINED', 'CANCELLED')),
  internal_notes     text CHECK (internal_notes IS NULL OR length(internal_notes) <= 4000),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT apartment_reservations_dates_check CHECK (check_out > check_in)
);

-- The same person cannot have two open requests for the same stay.
CREATE UNIQUE INDEX apartment_reservations_open_duplicate_uidx
  ON apartment_reservations (apartment_id, check_in, check_out, lower(guest_email))
  WHERE status IN ('REQUESTED', 'IN_REVIEW');
CREATE INDEX apartment_reservations_status_created_idx ON apartment_reservations (status, created_at DESC);
CREATE INDEX apartment_reservations_created_idx ON apartment_reservations (created_at DESC);
CREATE INDEX apartment_reservations_apartment_stay_idx ON apartment_reservations (apartment_id, check_in);
CREATE TRIGGER apartment_reservations_updated_at BEFORE UPDATE ON apartment_reservations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE apartment_reservation_status_history (
  id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reservation_id       uuid NOT NULL REFERENCES apartment_reservations (id) ON DELETE RESTRICT,
  status               text NOT NULL
                       CHECK (status IN ('REQUESTED', 'IN_REVIEW', 'CONFIRMED', 'DECLINED', 'CANCELLED')),
  note                 text CHECK (note IS NULL OR length(note) <= 2000),
  changed_by_admin_id  uuid REFERENCES admin_users (id) ON DELETE SET NULL,
  changed_by_label     text NOT NULL CHECK (length(changed_by_label) BETWEEN 1 AND 254),
  created_at           timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX apartment_reservation_status_history_reservation_idx
  ON apartment_reservation_status_history (reservation_id, created_at DESC, id DESC);
