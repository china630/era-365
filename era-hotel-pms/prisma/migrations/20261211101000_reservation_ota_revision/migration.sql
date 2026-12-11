-- Remember the last OTA revision applied to a stay so an older webhook
-- cannot reopen a cancelled reservation. Existing rows stay NULL.
ALTER TABLE "Reservation" ADD COLUMN IF NOT EXISTS "otaRevisionId" TEXT;
ALTER TABLE "Reservation" ADD COLUMN IF NOT EXISTS "otaRevisionAt" TIMESTAMP(3);
