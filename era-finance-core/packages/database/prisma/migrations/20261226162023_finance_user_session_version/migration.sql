-- Unified staff auth PR3: mirror Orchestrator session invalidation on Finance User only.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "session_version" INTEGER NOT NULL DEFAULT 0;