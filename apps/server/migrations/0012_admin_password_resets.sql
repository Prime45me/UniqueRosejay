-- 0012_admin_password_resets.sql - Single-use links for resetting an administrator's password by email.
-- Additive only: no existing table or row is changed. Follows 0011_payments.sql.

-- Only the SHA-256 hash of a link's token is stored. A link stops working when it expires or as soon as the
-- account's password changes for any reason (admin_users.password_changed_at is later than created_at).
CREATE TABLE admin_password_resets (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id    uuid NOT NULL REFERENCES admin_users (id) ON DELETE CASCADE,
  token_hash  text NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  created_at  timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at  timestamptz NOT NULL CHECK (expires_at > created_at)
);

CREATE INDEX admin_password_resets_admin_idx ON admin_password_resets (admin_id, created_at);
