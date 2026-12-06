-- Expand: store staff PIN as scrypt hash. Legacy satellite_staff_pin kept until backfill clears it.
ALTER TABLE "workforce_employments"
  ADD COLUMN IF NOT EXISTS "satellite_staff_pin_hash" VARCHAR(255);
