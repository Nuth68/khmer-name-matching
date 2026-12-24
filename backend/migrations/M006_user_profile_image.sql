ALTER TABLE app_users
  ADD COLUMN IF NOT EXISTS profile_image_data_url text;

ALTER TABLE app_users
  ADD CONSTRAINT app_users_profile_image_size_chk
  CHECK (profile_image_data_url IS NULL OR char_length(profile_image_data_url) <= 2800000);
