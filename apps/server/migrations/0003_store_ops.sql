-- 0003_store_ops.sql — Store operational management additions (Phase 3C).
-- Forward-only and purely additive. Does not drop, recreate or modify existing Store rows.

-- Safe product archival (NULL = active/not archived). Public Store queries exclude archived rows.
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS archived_at timestamptz;

CREATE INDEX IF NOT EXISTS products_not_archived_idx
  ON products (is_published, sort_order)
  WHERE archived_at IS NULL;

-- Append-only inventory adjustment history. Every manual stock update and cancellation restock
-- is recorded alongside the admin_audit_logs entry inside the same transaction.
CREATE TABLE IF NOT EXISTS stock_adjustments (
  id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  variant_id         uuid NOT NULL REFERENCES product_variants (id) ON DELETE RESTRICT,
  product_id         uuid NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
  previous_quantity  integer NOT NULL CHECK (previous_quantity >= 0),
  new_quantity       integer NOT NULL CHECK (new_quantity >= 0),
  delta              integer NOT NULL CHECK (new_quantity = previous_quantity + delta),
  reason             text NOT NULL CHECK (length(reason) BETWEEN 1 AND 80),
  note               text CHECK (note IS NULL OR length(note) <= 500),
  actor_admin_id     uuid REFERENCES admin_users (id) ON DELETE SET NULL,
  actor_label        text NOT NULL CHECK (length(actor_label) BETWEEN 1 AND 254),
  created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS stock_adjustments_variant_idx
  ON stock_adjustments (variant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS stock_adjustments_product_idx
  ON stock_adjustments (product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS stock_adjustments_created_idx
  ON stock_adjustments (created_at DESC);
