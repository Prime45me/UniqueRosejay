-- 0004_store_hardening.sql — Store hardening additions (Phase 3D).
-- Forward-only and purely additive: new nullable columns and indexes only. No existing rows change.

-- Idempotency for manual stock adjustments. A client sends a fresh UUID per intended adjustment;
-- retrying the same request (double-click, network retry) returns the original result instead of
-- applying the change twice. NULL for legacy rows and system-generated adjustments.
ALTER TABLE stock_adjustments
  ADD COLUMN IF NOT EXISTS request_id uuid;

CREATE UNIQUE INDEX IF NOT EXISTS stock_adjustments_request_id_key
  ON stock_adjustments (request_id)
  WHERE request_id IS NOT NULL;

-- Links cancellation restocks to their order. The partial unique index makes it impossible for the
-- same order to restore the same variant twice, independently of the application-level status lock.
ALTER TABLE stock_adjustments
  ADD COLUMN IF NOT EXISTS order_id uuid REFERENCES orders (id) ON DELETE RESTRICT;

CREATE UNIQUE INDEX IF NOT EXISTS stock_adjustments_order_restock_key
  ON stock_adjustments (order_id, variant_id)
  WHERE order_id IS NOT NULL AND reason = 'order_cancelled';

-- History filtering by reason and actor.
CREATE INDEX IF NOT EXISTS stock_adjustments_reason_idx
  ON stock_adjustments (reason, created_at DESC);
CREATE INDEX IF NOT EXISTS stock_adjustments_actor_idx
  ON stock_adjustments (actor_admin_id, created_at DESC);

-- Audit-log filtering by action.
CREATE INDEX IF NOT EXISTS admin_audit_logs_action_idx
  ON admin_audit_logs (action, created_at DESC);
