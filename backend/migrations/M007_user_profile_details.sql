ALTER TABLE app_users
  ADD COLUMN IF NOT EXISTS job_title text,
  ADD COLUMN IF NOT EXISTS phone_number text;

ALTER TABLE app_users
  ADD CONSTRAINT app_users_job_title_length_chk
  CHECK (job_title IS NULL OR char_length(job_title) <= 120);

ALTER TABLE app_users
  ADD CONSTRAINT app_users_phone_number_length_chk
  CHECK (phone_number IS NULL OR char_length(phone_number) <= 32);
