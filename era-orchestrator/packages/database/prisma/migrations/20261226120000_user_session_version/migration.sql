-- Unified auth PR2: orchestrator session invalidation counter
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "session_version" INTEGER NOT NULL DEFAULT 0;