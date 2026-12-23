-- Track when a prepay deposit long_id was consumed on a settlement sale (API 6.20).
ALTER TABLE "FolioDeposit" ADD COLUMN "fiscalPrepayAppliedAt" TIMESTAMP(3);