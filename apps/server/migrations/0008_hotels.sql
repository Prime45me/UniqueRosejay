-- 0008_hotels.sql - Hotels: listings, accommodation categories, photographs and reservation requests (Phase 4A).
-- Additive only: no existing table is changed.
--
-- There are deliberately no columns for prices, deposits, room counts or availability. URJ has not supplied
-- them, so a reservation is a REQUEST that staff answer; nothing here holds or allocates a room.

CREATE TABLE hotels (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug          text NOT NULL UNIQUE
                CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug) <= 120 AND slug <> 'reservations'),
  name          text NOT NULL CHECK (length(name) BETWEEN 2 AND 160),
  location      text CHECK (location IS NULL OR length(location) BETWEEN 1 AND 200),
  summary       text CHECK (summary IS NULL OR length(summary) BETWEEN 1 AND 400),
  description   text CHECK (description IS NULL OR length(description) BETWEEN 1 AND 5000),
  facilities    text[] NOT NULL DEFAULT '{}' CHECK (cardinality(facilities) <= 40),
  is_published  boolean NOT NULL DEFAULT false,
  sort_order    integer NOT NULL DEFAULT 0 CHECK (sort_order BETWEEN 0 AND 9999),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  -- A page without these details cannot be shown to customers.
  CONSTRAINT hotels_published_complete_check
    CHECK (NOT is_published OR (location IS NOT NULL AND summary IS NOT NULL AND description IS NOT NULL))
);

CREATE INDEX hotels_published_idx ON hotels (sort_order, name) WHERE is_published;
CREATE TRIGGER hotels_updated_at BEFORE UPDATE ON hotels
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE hotel_room_types (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hotel_id     uuid NOT NULL REFERENCES hotels (id) ON DELETE RESTRICT,
  name         text NOT NULL CHECK (length(name) BETWEEN 2 AND 120),
  description  text CHECK (description IS NULL OR length(description) BETWEEN 1 AND 1000),
  -- NULL until URJ confirms how many guests the category takes.
  max_guests   integer CHECK (max_guests IS NULL OR max_guests BETWEEN 1 AND 50),
  features     text[] NOT NULL DEFAULT '{}' CHECK (cardinality(features) <= 30),
  sort_order   integer NOT NULL DEFAULT 0 CHECK (sort_order BETWEEN 0 AND 9999),
  is_active    boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  -- Lets a reservation prove that its category belongs to its hotel.
  UNIQUE (id, hotel_id)
);

CREATE UNIQUE INDEX hotel_room_types_name_uidx ON hotel_room_types (hotel_id, lower(name));
CREATE INDEX hotel_room_types_hotel_idx ON hotel_room_types (hotel_id, sort_order);
CREATE TRIGGER hotel_room_types_updated_at BEFORE UPDATE ON hotel_room_types
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE hotel_images (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hotel_id         uuid NOT NULL REFERENCES hotels (id) ON DELETE RESTRICT,
  src              text NOT NULL CHECK (length(src) BETWEEN 1 AND 500),
  alt              text NOT NULL CHECK (length(alt) BETWEEN 1 AND 300),
  width            integer NOT NULL CHECK (width > 0),
  height           integer NOT NULL CHECK (height > 0),
  -- True until an administrator states that the photograph shows this hotel.
  is_illustrative  boolean NOT NULL DEFAULT true,
  sort_order       integer NOT NULL DEFAULT 0 CHECK (sort_order BETWEEN 0 AND 999),
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX hotel_images_hotel_idx ON hotel_images (hotel_id, sort_order, id);
CREATE INDEX hotel_images_src_idx ON hotel_images (src);

CREATE TABLE hotel_reservations (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference          text NOT NULL UNIQUE CHECK (reference ~ '^URJ-HR-[A-Z0-9]{8}$'),
  access_token_hash  text NOT NULL,
  idempotency_key    uuid NOT NULL UNIQUE,
  hotel_id           uuid NOT NULL REFERENCES hotels (id) ON DELETE RESTRICT,
  -- NULL means the guest stated no preference.
  room_type_id       uuid,
  -- What the guest saw when asking; later edits to the hotel do not rewrite a request.
  hotel_name         text NOT NULL,
  room_type_name     text,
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
  CONSTRAINT hotel_reservations_dates_check CHECK (check_out > check_in),
  CONSTRAINT hotel_reservations_room_name_check CHECK ((room_type_id IS NULL) = (room_type_name IS NULL)),
  CONSTRAINT hotel_reservations_room_type_fk
    FOREIGN KEY (room_type_id, hotel_id) REFERENCES hotel_room_types (id, hotel_id) ON DELETE RESTRICT
);

-- The same person cannot have two open requests for the same stay.
CREATE UNIQUE INDEX hotel_reservations_open_duplicate_uidx
  ON hotel_reservations (hotel_id, coalesce(room_type_id, '00000000-0000-0000-0000-000000000000'::uuid),
                         check_in, check_out, lower(guest_email))
  WHERE status IN ('REQUESTED', 'IN_REVIEW');
CREATE INDEX hotel_reservations_status_created_idx ON hotel_reservations (status, created_at DESC);
CREATE INDEX hotel_reservations_created_idx ON hotel_reservations (created_at DESC);
CREATE INDEX hotel_reservations_hotel_stay_idx ON hotel_reservations (hotel_id, check_in);
CREATE INDEX hotel_reservations_room_type_idx ON hotel_reservations (room_type_id) WHERE room_type_id IS NOT NULL;
CREATE TRIGGER hotel_reservations_updated_at BEFORE UPDATE ON hotel_reservations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE hotel_reservation_status_history (
  id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reservation_id       uuid NOT NULL REFERENCES hotel_reservations (id) ON DELETE RESTRICT,
  status               text NOT NULL
                       CHECK (status IN ('REQUESTED', 'IN_REVIEW', 'CONFIRMED', 'DECLINED', 'CANCELLED')),
  note                 text CHECK (note IS NULL OR length(note) <= 2000),
  changed_by_admin_id  uuid REFERENCES admin_users (id) ON DELETE SET NULL,
  changed_by_label     text NOT NULL CHECK (length(changed_by_label) BETWEEN 1 AND 254),
  created_at           timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX hotel_reservation_status_history_reservation_idx
  ON hotel_reservation_status_history (reservation_id, created_at DESC, id DESC);
