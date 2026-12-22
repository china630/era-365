-- Additive nullable JSON for vendor-blind fiscal receipt ids. Existing rows stay valid.
ALTER TABLE "B2BOrder" ADD COLUMN IF NOT EXISTS "fiscalMetadata" JSONB;
