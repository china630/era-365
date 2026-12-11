-- Create-only: guest acquirer config and payment intents. No card number columns.

CREATE TYPE "HotelPaymentProvider" AS ENUM ('MOCK', 'KAPITAL', 'ABB', 'PASHA');
CREATE TYPE "HotelPaymentMode" AS ENUM ('PAYMENT_LINK', 'PRE_AUTH', 'CARD_ON_FILE');
CREATE TYPE "HotelPaymentIntentStatus" AS ENUM ('PENDING', 'AUTHORIZED', 'CAPTURED', 'VOIDED', 'REFUNDED', 'FAILED', 'EXPIRED');

CREATE TABLE "HotelPaymentProviderConfig" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "provider" "HotelPaymentProvider" NOT NULL DEFAULT 'MOCK',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "credentialsEncrypted" TEXT,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "HotelPaymentProviderConfig_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "HotelPaymentProviderConfig_organizationId_key" ON "HotelPaymentProviderConfig"("organizationId");
CREATE INDEX "HotelPaymentProviderConfig_organizationId_idx" ON "HotelPaymentProviderConfig"("organizationId");

CREATE TABLE "HotelPaymentIntent" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "reservationId" TEXT NOT NULL,
    "folioId" TEXT,
    "provider" "HotelPaymentProvider" NOT NULL,
    "mode" "HotelPaymentMode" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "capturedAmount" DECIMAL(12,2),
    "refundedAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'AZN',
    "status" "HotelPaymentIntentStatus" NOT NULL DEFAULT 'PENDING',
    "externalRef" TEXT,
    "paymentUrl" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "fiscalReceiptId" TEXT,
    "folioPaymentId" TEXT,
    "publicTokenHash" TEXT,
    "failureCode" TEXT,
    "expiresAt" TIMESTAMP(3),
    "authorizedAt" TIMESTAMP(3),
    "capturedAt" TIMESTAMP(3),
    "voidedAt" TIMESTAMP(3),
    "refundedAt" TIMESTAMP(3),
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "HotelPaymentIntent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "HotelPaymentIntent_folioPaymentId_key" ON "HotelPaymentIntent"("folioPaymentId");
CREATE UNIQUE INDEX "HotelPaymentIntent_organizationId_idempotencyKey_key" ON "HotelPaymentIntent"("organizationId", "idempotencyKey");
CREATE INDEX "HotelPaymentIntent_organizationId_idx" ON "HotelPaymentIntent"("organizationId");
CREATE INDEX "HotelPaymentIntent_reservationId_idx" ON "HotelPaymentIntent"("reservationId");
CREATE INDEX "HotelPaymentIntent_folioId_idx" ON "HotelPaymentIntent"("folioId");
CREATE INDEX "HotelPaymentIntent_status_idx" ON "HotelPaymentIntent"("status");
CREATE INDEX "HotelPaymentIntent_externalRef_idx" ON "HotelPaymentIntent"("externalRef");

ALTER TABLE "HotelPaymentIntent" ADD CONSTRAINT "HotelPaymentIntent_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "Reservation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HotelPaymentIntent" ADD CONSTRAINT "HotelPaymentIntent_folioId_fkey" FOREIGN KEY ("folioId") REFERENCES "Folio"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HotelPaymentIntent" ADD CONSTRAINT "HotelPaymentIntent_folioPaymentId_fkey" FOREIGN KEY ("folioPaymentId") REFERENCES "FolioPayment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
