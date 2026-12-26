-- Unified staff auth PR4: orchestrator session invalidation + UUID sub bridge (additive only).
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "session_version" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "control_plane_user_id" UUID;
CREATE UNIQUE INDEX IF NOT EXISTS "User_control_plane_user_id_key" ON "User"("control_plane_user_id");