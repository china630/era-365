-- Orchestrator-only staff passwords: drop alternate hash table; keep one-time import markers.
DROP TABLE IF EXISTS "user_staff_password_credentials";

CREATE TABLE IF NOT EXISTS "user_staff_satellite_imports" (
  "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
  "user_id" UUID NOT NULL,
  "label" VARCHAR(128) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_staff_satellite_imports_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "user_staff_satellite_imports_user_id_label_key"
  ON "user_staff_satellite_imports"("user_id", "label");

CREATE INDEX IF NOT EXISTS "user_staff_satellite_imports_user_id_idx"
  ON "user_staff_satellite_imports"("user_id");

ALTER TABLE "user_staff_satellite_imports"
  ADD CONSTRAINT "user_staff_satellite_imports_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;