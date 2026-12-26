-- Unified staff session columns (PR4)
ALTER TABLE "OpsUser" ADD COLUMN IF NOT EXISTS "session_version" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "OpsUser" ADD COLUMN IF NOT EXISTS "control_plane_user_id" UUID;
CREATE UNIQUE INDEX IF NOT EXISTS "OpsUser_control_plane_user_id_key" ON "OpsUser"("control_plane_user_id");
