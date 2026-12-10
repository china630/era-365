-- Infotour package variants (charge mode, included procedures, extras payer). Create-only.

CREATE TYPE "SellableChargeMode" AS ENUM ('TARIFF', 'COMPLIMENTARY');
CREATE TYPE "StayExtrasPayer" AS ENUM ('STAY', 'GUEST');

ALTER TABLE "HotelSellablePackage" ADD COLUMN "included_procedure_count" INTEGER;
ALTER TABLE "HotelSellablePackage" ADD COLUMN "charge_mode" "SellableChargeMode" NOT NULL DEFAULT 'TARIFF';
ALTER TABLE "HotelSellablePackage" ADD COLUMN "comp_reason" TEXT;
ALTER TABLE "HotelSellablePackage" ADD COLUMN "extras_payer" "StayExtrasPayer" NOT NULL DEFAULT 'STAY';
ALTER TABLE "HotelSellablePackage" ADD COLUMN "auto_release_hours" INTEGER;
ALTER TABLE "HotelSellablePackage" ADD COLUMN "content_source_code" TEXT;
