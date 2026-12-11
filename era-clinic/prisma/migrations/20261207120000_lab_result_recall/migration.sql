-- Recall marker for a lab result moved off the wrong patient. Create-only; do not edit applied migrations.

ALTER TABLE "LabResult" ADD COLUMN IF NOT EXISTS "recalled_at" TIMESTAMP(3);
ALTER TABLE "LabResult" ADD COLUMN IF NOT EXISTS "recall_reason" TEXT;
ALTER TABLE "LabResult" ADD COLUMN IF NOT EXISTS "recalled_by_user_id" TEXT;
