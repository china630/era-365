-- Additive nullable JSON for vendor-blind fiscal receipt ids. Existing rows stay valid.
ALTER TABLE "tickets" ADD COLUMN IF NOT EXISTS "fiscal_metadata" JSONB;
