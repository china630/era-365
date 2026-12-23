-- Deferred Omnitech prepay offset when deposit long_id is not ready yet.
ALTER TABLE "FolioSettlement" ADD COLUMN "prepayOffsetFiscalPending" BOOLEAN NOT NULL DEFAULT false;