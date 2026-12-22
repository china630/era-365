-- Additive nullable JSON for vendor-blind fiscal receipt ids. Existing rows stay valid.
ALTER TABLE "WorkOrder" ADD COLUMN IF NOT EXISTS "fiscalMetadata" JSONB;
