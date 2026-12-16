-- Create-only: portal poll settings, filing deadline, and our status history.

CREATE TYPE "RegistrationDeadlineKind" AS ENUM ('CALENDAR', 'WORKING');

ALTER TABLE "HotelMigrationSettings" ADD COLUMN "pollIntervalMinutes" INTEGER NOT NULL DEFAULT 15;
ALTER TABLE "HotelMigrationSettings" ADD COLUMN "registrationDeadlineDays" INTEGER NOT NULL DEFAULT 15;
ALTER TABLE "HotelMigrationSettings" ADD COLUMN "registrationDeadlineKind" "RegistrationDeadlineKind" NOT NULL DEFAULT 'CALENDAR';
ALTER TABLE "HotelMigrationSettings" ADD COLUMN "portalPageSize" INTEGER NOT NULL DEFAULT 20;
ALTER TABLE "HotelMigrationSettings" ADD COLUMN "lastPortalPollAt" TIMESTAMP(3);

CREATE TABLE "EregStatusHistory" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "fromStatus" "EregFunnelStatus",
    "toStatus" "EregFunnelStatus" NOT NULL,
    "fromPortalCode" INTEGER,
    "toPortalCode" INTEGER,
    "seenAt" TIMESTAMP(3) NOT NULL,
    "rejectionReason" TEXT,
    "rawJson" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EregStatusHistory_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "EregStatusHistory_organizationId_idx" ON "EregStatusHistory"("organizationId");
CREATE INDEX "EregStatusHistory_registrationId_seenAt_idx" ON "EregStatusHistory"("registrationId", "seenAt");

ALTER TABLE "EregStatusHistory" ADD CONSTRAINT "EregStatusHistory_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "MigrationRegistration"("id") ON DELETE CASCADE ON UPDATE CASCADE;
