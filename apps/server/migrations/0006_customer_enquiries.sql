-- 0006_customer_enquiries.sql - Customer enquiry inbox and notification outbox.
-- Additive only. Existing fulfilment and order records are unchanged.

CREATE TABLE IF NOT EXISTS customer_enquiries (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference       text NOT NULL UNIQUE CHECK (reference ~ '^URJ-EQ-[A-Z0-9]{8}$'),
  name            text NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
  email           text NOT NULL CHECK (length(email) BETWEEN 3 AND 254),
  phone           text CHECK (phone IS NULL OR (length(phone) BETWEEN 5 AND 40)),
  category        text NOT NULL CHECK (category IN ('General inquiry', 'Store', 'Hotels', 'Apartments')),
  message         text NOT NULL CHECK (length(message) BETWEEN 10 AND 4000),
  status          text NOT NULL DEFAULT 'NEW'
                  CHECK (status IN ('NEW', 'IN_PROGRESS', 'RESOLVED')),
  internal_notes  text CHECK (internal_notes IS NULL OR length(internal_notes) <= 4000),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS customer_enquiries_status_created_idx
  ON customer_enquiries (status, created_at DESC);
CREATE INDEX IF NOT EXISTS customer_enquiries_created_idx
  ON customer_enquiries (created_at DESC);
CREATE INDEX IF NOT EXISTS customer_enquiries_email_idx
  ON customer_enquiries (lower(email));

CREATE TRIGGER customer_enquiries_updated_at BEFORE UPDATE ON customer_enquiries
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS customer_enquiry_status_history (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  enquiry_id       uuid NOT NULL REFERENCES customer_enquiries (id) ON DELETE RESTRICT,
  status           text NOT NULL CHECK (status IN ('NEW', 'IN_PROGRESS', 'RESOLVED')),
  note             text CHECK (note IS NULL OR length(note) <= 2000),
  changed_by_admin_id uuid REFERENCES admin_users (id) ON DELETE SET NULL,
  changed_by_label text NOT NULL CHECK (length(changed_by_label) BETWEEN 1 AND 254),
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS customer_enquiry_status_history_enquiry_idx
  ON customer_enquiry_status_history (enquiry_id, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS notification_outbox (
  id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  notification_type  text NOT NULL CHECK (length(notification_type) BETWEEN 1 AND 80),
  event_reference    text NOT NULL CHECK (length(event_reference) BETWEEN 1 AND 128),
  recipient_address  text,
  template_id        text NOT NULL CHECK (length(template_id) BETWEEN 1 AND 128),
  delivery_status    text NOT NULL
                     CHECK (delivery_status IN ('PENDING', 'NOT_CONFIGURED', 'SENT', 'FAILED')),
  attempt_count      integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  failure_message    text CHECK (failure_message IS NULL OR length(failure_message) <= 500),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  delivered_at       timestamptz
);

CREATE INDEX IF NOT EXISTS notification_outbox_status_created_idx
  ON notification_outbox (delivery_status, created_at DESC);
CREATE INDEX IF NOT EXISTS notification_outbox_event_idx
  ON notification_outbox (event_reference);
