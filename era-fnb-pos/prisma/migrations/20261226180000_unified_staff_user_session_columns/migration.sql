-- Unified staff session columns (PR4)
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "session_version" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "control_plane_user_id" UUID;
CREATE UNIQUE INDEX IF NOT EXISTS "users_control_plane_user_id_key" ON "users"("control_plane_user_id");
