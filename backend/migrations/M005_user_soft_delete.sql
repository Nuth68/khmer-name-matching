ALTER TABLE app_users
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE INDEX IF NOT EXISTS app_users_live_created_idx
  ON app_users (created_at DESC)
  WHERE deleted_at IS NULL;

