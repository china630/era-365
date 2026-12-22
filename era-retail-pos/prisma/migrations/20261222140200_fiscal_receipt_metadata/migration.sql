-- Additive nullable JSON for vendor-blind fiscal receipt ids. Existing rows stay valid.
ALTER TABLE "Receipt" ADD COLUMN IF NOT EXISTS "fiscalMetadata" JSONB;
