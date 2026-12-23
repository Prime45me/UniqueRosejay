-- 0005_order_fulfilment.sql - Preparation for internal order fulfilment operations.
-- Additive and forward-only: existing orders remain at NOT_RECORDED and keep their lifecycle status.

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS internal_fulfilment_note text
    CHECK (internal_fulfilment_note IS NULL OR length(internal_fulfilment_note) <= 2000),
  ADD COLUMN IF NOT EXISTS handover_status text NOT NULL DEFAULT 'NOT_RECORDED'
    CHECK (handover_status IN ('NOT_RECORDED', 'RECORDED')),
  ADD COLUMN IF NOT EXISTS handover_at timestamptz,
  ADD COLUMN IF NOT EXISTS handover_recorded_by_admin_id uuid
    REFERENCES admin_users (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS handover_recorded_by_label text;

ALTER TABLE orders
  ADD CONSTRAINT orders_handover_consistent_check CHECK (
    (handover_status = 'NOT_RECORDED'
      AND handover_at IS NULL
      AND handover_recorded_by_admin_id IS NULL
      AND handover_recorded_by_label IS NULL)
    OR
    (handover_status = 'RECORDED'
      AND handover_at IS NOT NULL
      AND handover_recorded_by_admin_id IS NOT NULL
      AND handover_recorded_by_label IS NOT NULL)
  );

CREATE TABLE IF NOT EXISTS order_fulfilment_history (
  id                    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id              uuid NOT NULL REFERENCES orders (id) ON DELETE RESTRICT,
  activity_type         text NOT NULL
                        CHECK (activity_type IN ('INTERNAL_NOTE_UPDATED', 'HANDOVER_RECORDED')),
  note                  text CHECK (note IS NULL OR length(note) <= 2000),
  actor_admin_id        uuid REFERENCES admin_users (id) ON DELETE SET NULL,
  actor_label           text NOT NULL CHECK (length(actor_label) BETWEEN 1 AND 254),
  created_at            timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS order_fulfilment_history_order_idx
  ON order_fulfilment_history (order_id, created_at DESC, id DESC);

CREATE UNIQUE INDEX IF NOT EXISTS order_fulfilment_handover_once_uidx
  ON order_fulfilment_history (order_id)
  WHERE activity_type = 'HANDOVER_RECORDED';
