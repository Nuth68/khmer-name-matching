-- M004_auth_sessions.sql — Authentication & refresh session support (W4-04 / T340)
BEGIN;

ALTER TABLE app_users
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS password_hash text,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS organization_name text;

ALTER TABLE app_users
  DROP CONSTRAINT IF EXISTS app_users_role_check;

ALTER TABLE app_users
  ADD CONSTRAINT app_users_role_check
    CHECK (role IN ('SUPERADMIN', 'ADMIN', 'REVIEWER', 'VIEWER', 'superadmin', 'admin', 'reviewer', 'operator', 'viewer'));

ALTER TABLE app_users
  DROP CONSTRAINT IF EXISTS app_users_status_check;

ALTER TABLE app_users
  ADD CONSTRAINT app_users_status_check
    CHECK (status IN ('PENDING', 'ACTIVE', 'REJECTED', 'SUSPENDED'));

CREATE UNIQUE INDEX IF NOT EXISTS app_users_email_lower_uq
  ON app_users (lower(email))
  WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS auth_refresh_sessions (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  family_id      uuid NOT NULL,
  token_hash     text NOT NULL UNIQUE,
  expires_at     timestamptz NOT NULL,
  revoked_at     timestamptz,
  replaced_by_id uuid REFERENCES auth_refresh_sessions(id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS auth_refresh_sessions_user_idx
  ON auth_refresh_sessions(user_id);

CREATE INDEX IF NOT EXISTS auth_refresh_sessions_family_idx
  ON auth_refresh_sessions(family_id);

COMMIT;
