-- Create-only: e-regv2 funnel, sealed portal settings, compressed document scans.

CREATE TYPE "EregFunnelStatus" AS ENUM (
  'TO_SEND',
  'SUBMITTED',
  'ACTIVE',
  'REJECTED',
  'NEEDS_TERMINATION',
  'TERMINATED',
  'CANCELLED'
);

ALTER TABLE "MigrationRegistration" ADD COLUMN "eregStatus" "EregFunnelStatus";
ALTER TABLE "MigrationRegistration" ADD COLUMN "portalStatusCode" INTEGER;
ALTER TABLE "MigrationRegistration" ADD COLUMN "portalRegistrationId" TEXT;
ALTER TABLE "MigrationRegistration" ADD COLUMN "portalAppNumber" TEXT;
ALTER TABLE "MigrationRegistration" ADD COLUMN "validUntil" TIMESTAMP(3);
ALTER TABLE "MigrationRegistration" ADD COLUMN "daysRemain" INTEGER;
ALTER TABLE "MigrationRegistration" ADD COLUMN "terminationDate" TIMESTAMP(3);
ALTER TABLE "MigrationRegistration" ADD COLUMN "rejectionReason" TEXT;
ALTER TABLE "MigrationRegistration" ADD COLUMN "notificationHtmlKey" TEXT;
ALTER TABLE "MigrationRegistration" ADD COLUMN "eregFormJson" TEXT;

CREATE INDEX "MigrationRegistration_eregStatus_idx" ON "MigrationRegistration"("eregStatus");

CREATE TABLE "HotelMigrationSettings" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "usernameSeal" TEXT NOT NULL,
    "passwordSeal" TEXT NOT NULL,
    "portalAddressId" TEXT,
    "portalAddressLabel" TEXT,
    "stayPeriodDays" INTEGER NOT NULL DEFAULT 90,
    "arrivalReasonCode" TEXT NOT NULL DEFAULT '9',
    "applicantPersonCode" TEXT NOT NULL DEFAULT '2',
    "notificationLanguage" TEXT NOT NULL DEFAULT '1',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "HotelMigrationSettings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "HotelMigrationSettings_organizationId_key" ON "HotelMigrationSettings"("organizationId");
CREATE INDEX "HotelMigrationSettings_organizationId_idx" ON "HotelMigrationSettings"("organizationId");

CREATE TABLE "EregPortalSession" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "cookieJarSeal" TEXT NOT NULL,
    "csrfSeal" TEXT,
    "signedInAt" TIMESTAMP(3),
    "twoFactorPending" BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EregPortalSession_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "EregPortalSession_organizationId_idx" ON "EregPortalSession"("organizationId");
CREATE INDEX "EregPortalSession_organizationId_expiresAt_idx" ON "EregPortalSession"("organizationId", "expiresAt");

CREATE TABLE "EregCatalogCache" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "catalogKey" TEXT NOT NULL,
    "payloadJson" TEXT NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EregCatalogCache_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EregCatalogCache_organizationId_catalogKey_key" ON "EregCatalogCache"("organizationId", "catalogKey");
CREATE INDEX "EregCatalogCache_organizationId_idx" ON "EregCatalogCache"("organizationId");

CREATE TABLE "GuestDocumentScan" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "guestId" TEXT NOT NULL,
    "guestDocumentId" TEXT,
    "globalPersonId" TEXT,
    "mdmDocumentId" TEXT,
    "pageIndex" INTEGER NOT NULL DEFAULT 0,
    "role" TEXT NOT NULL DEFAULT 'PAGE',
    "storageKey" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GuestDocumentScan_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "GuestDocumentScan_guestId_idx" ON "GuestDocumentScan"("guestId");
CREATE INDEX "GuestDocumentScan_organizationId_idx" ON "GuestDocumentScan"("organizationId");
CREATE INDEX "GuestDocumentScan_globalPersonId_idx" ON "GuestDocumentScan"("globalPersonId");

ALTER TABLE "GuestDocumentScan" ADD CONSTRAINT "GuestDocumentScan_guestId_fkey" FOREIGN KEY ("guestId") REFERENCES "Guest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
