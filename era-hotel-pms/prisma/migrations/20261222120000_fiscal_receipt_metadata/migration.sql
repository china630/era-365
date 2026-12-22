-- Additive nullable JSON for vendor-blind fiscal receipt ids. Existing rows stay valid.
ALTER TABLE "FolioPayment" ADD COLUMN IF NOT EXISTS "fiscalMetadata" JSONB;
ALTER TABLE "FolioDeposit" ADD COLUMN IF NOT EXISTS "fiscalMetadata" JSONB;
ALTER TABLE "HotelPaymentIntent" ADD COLUMN IF NOT EXISTS "fiscalMetadata" JSONB;
ALTER TABLE "SettlementPendingCharge" ADD COLUMN IF NOT EXISTS "fiscalMetadata" JSONB;
