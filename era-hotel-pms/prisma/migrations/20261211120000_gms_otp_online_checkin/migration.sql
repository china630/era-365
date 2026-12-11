-- Create-only: GMS email-OTP session, registration phase history, online check-in invites.

CREATE TYPE "GmsPhase" AS ENUM ('AWAITING', 'SENT', 'REGISTERED', 'ERROR');

CREATE TYPE "OnlineCheckInStatus" AS ENUM ('AWAITING', 'COMPLETED');

ALTER TABLE "MigrationRegistration" ADD COLUMN "gmsPhase" "GmsPhase";

CREATE INDEX "MigrationRegistration_gmsPhase_idx" ON "MigrationRegistration"("gmsPhase");

CREATE TABLE "GmsOtpChallenge" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "emailNormalized" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GmsOtpChallenge_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "GmsOtpChallenge_organizationId_idx" ON "GmsOtpChallenge"("organizationId");
CREATE INDEX "GmsOtpChallenge_organizationId_createdAt_idx" ON "GmsOtpChallenge"("organizationId", "createdAt");

CREATE TABLE "GmsPortalSession" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "emailNormalized" TEXT NOT NULL,
    "tokenSeal" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GmsPortalSession_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "GmsPortalSession_organizationId_idx" ON "GmsPortalSession"("organizationId");
CREATE INDEX "GmsPortalSession_organizationId_expiresAt_idx" ON "GmsPortalSession"("organizationId", "expiresAt");

CREATE TABLE "GmsStatusEvent" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "phase" "GmsPhase" NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GmsStatusEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "GmsStatusEvent_registrationId_idx" ON "GmsStatusEvent"("registrationId");
CREATE INDEX "GmsStatusEvent_organizationId_idx" ON "GmsStatusEvent"("organizationId");

ALTER TABLE "GmsStatusEvent"
  ADD CONSTRAINT "GmsStatusEvent_registrationId_fkey"
  FOREIGN KEY ("registrationId") REFERENCES "MigrationRegistration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "OnlineCheckInInvite" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "reservationId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OnlineCheckInInvite_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OnlineCheckInInvite_tokenHash_key" ON "OnlineCheckInInvite"("tokenHash");
CREATE INDEX "OnlineCheckInInvite_organizationId_idx" ON "OnlineCheckInInvite"("organizationId");
CREATE INDEX "OnlineCheckInInvite_reservationId_idx" ON "OnlineCheckInInvite"("reservationId");

ALTER TABLE "OnlineCheckInInvite"
  ADD CONSTRAINT "OnlineCheckInInvite_reservationId_fkey"
  FOREIGN KEY ("reservationId") REFERENCES "Reservation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "PreArrivalSubmission" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "reservationId" TEXT NOT NULL,
    "guestId" TEXT NOT NULL,
    "status" "OnlineCheckInStatus" NOT NULL DEFAULT 'AWAITING',
    "citizenship" TEXT,
    "birthDate" DATE,
    "documentType" TEXT,
    "documentLast4" TEXT,
    "arrivalTime" TEXT,
    "documentMetaJson" TEXT,
    "rulesAcceptedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PreArrivalSubmission_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PreArrivalSubmission_organizationId_idx" ON "PreArrivalSubmission"("organizationId");
CREATE INDEX "PreArrivalSubmission_reservationId_idx" ON "PreArrivalSubmission"("reservationId");
CREATE INDEX "PreArrivalSubmission_guestId_idx" ON "PreArrivalSubmission"("guestId");

ALTER TABLE "PreArrivalSubmission"
  ADD CONSTRAINT "PreArrivalSubmission_reservationId_fkey"
  FOREIGN KEY ("reservationId") REFERENCES "Reservation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PreArrivalSubmission"
  ADD CONSTRAINT "PreArrivalSubmission_guestId_fkey"
  FOREIGN KEY ("guestId") REFERENCES "Guest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
