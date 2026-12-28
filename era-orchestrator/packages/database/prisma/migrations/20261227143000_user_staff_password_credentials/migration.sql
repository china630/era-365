-- Alternate staff password hashes (satellite migration / preserved credentials). Primary remains users.password_hash.
CREATE TABLE IF NOT EXISTS "user_staff_password_credentials" (
  "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
  "user_id" UUID NOT NULL,
  "password_hash" TEXT NOT NULL,
  "label" VARCHAR(64),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revoked_at" TIMESTAMPTZ(6),
  CONSTRAINT "user_staff_password_credentials_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "user_staff_password_credentials_user_id_idx"
  ON "user_staff_password_credentials"("user_id");

ALTER TABLE "user_staff_password_credentials"
  ADD CONSTRAINT "user_staff_password_credentials_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;