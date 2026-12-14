-- Retry metadata for department-clinic consumable outbox. Additive only.
ALTER TABLE "consumption_outbox" ADD COLUMN IF NOT EXISTS "flagged_reason" TEXT;
ALTER TABLE "consumption_outbox" ADD COLUMN IF NOT EXISTS "next_attempt_at" TIMESTAMP(3);
ALTER TABLE "consumption_outbox" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX IF NOT EXISTS "consumption_outbox_status_next_attempt_at_idx"
  ON "consumption_outbox"("status", "next_attempt_at");
