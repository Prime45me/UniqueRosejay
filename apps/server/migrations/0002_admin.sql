-- 0002_admin.sql — Centralized administration foundation (Phase 3B).
-- Forward-only and purely additive. Does not modify any 0001_store table.
-- Reuses set_updated_at() created in 0001_store.sql.

-- ---------------------------------------------------------------------------
-- Administrators
-- ---------------------------------------------------------------------------

CREATE TABLE admin_users (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email                text NOT NULL CHECK (length(email) BETWEEN 3 AND 254),
  full_name            text NOT NULL CHECK (length(full_name) BETWEEN 1 AND 160),
  -- Format: $scrypt$N=...,r=...,p=...$<salt_b64url>$<derived_b64url>
  password_hash        text NOT NULL CHECK (length(password_hash) >= 40),
  role                 text NOT NULL CHECK (role IN ('admin', 'super_admin')),
  status               text NOT NULL DEFAULT 'active'
                       CHECK (status IN ('active', 'inactive', 'suspended')),
  last_login_at        timestamptz,
  password_changed_at  timestamptz NOT NULL DEFAULT now(),
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

-- Case-insensitive uniqueness so Alice@URJ.com and alice@urj.com cannot coexist.
CREATE UNIQUE INDEX admin_users_email_lower_uidx ON admin_users (lower(email));
CREATE INDEX admin_users_role_status_idx ON admin_users (role, status);
CREATE TRIGGER admin_users_updated_at BEFORE UPDATE ON admin_users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- Administrator sessions (opaque token; only SHA-256 hash is stored)
-- ---------------------------------------------------------------------------

CREATE TABLE admin_sessions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id      uuid NOT NULL REFERENCES admin_users (id) ON DELETE CASCADE,
  token_hash    text NOT NULL UNIQUE,
  ip_address    text,
  user_agent    text CHECK (user_agent IS NULL OR length(user_agent) <= 512),
  expires_at    timestamptz NOT NULL,
  last_seen_at  timestamptz NOT NULL DEFAULT now(),
  revoked_at    timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX admin_sessions_admin_active_idx ON admin_sessions (admin_id, expires_at)
  WHERE revoked_at IS NULL;
CREATE INDEX admin_sessions_expires_idx ON admin_sessions (expires_at);

-- ---------------------------------------------------------------------------
-- Administrative audit trail (append-only; never stores secrets)
-- ---------------------------------------------------------------------------

CREATE TABLE admin_audit_logs (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_admin_id  uuid REFERENCES admin_users (id) ON DELETE SET NULL,
  actor_label     text NOT NULL DEFAULT 'system' CHECK (length(actor_label) BETWEEN 1 AND 254),
  action          text NOT NULL CHECK (length(action) BETWEEN 1 AND 80),
  entity_type     text NOT NULL CHECK (length(entity_type) BETWEEN 1 AND 64),
  entity_id       text CHECK (entity_id IS NULL OR length(entity_id) <= 128),
  metadata        jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  ip_address      text,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX admin_audit_logs_created_idx ON admin_audit_logs (created_at DESC);
CREATE INDEX admin_audit_logs_actor_idx ON admin_audit_logs (actor_admin_id, created_at DESC);
CREATE INDEX admin_audit_logs_entity_idx ON admin_audit_logs (entity_type, entity_id);
