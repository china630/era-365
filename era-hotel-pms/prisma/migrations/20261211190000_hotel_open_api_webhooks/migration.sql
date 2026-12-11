-- Create-only: hotel Open API keys, webhook outbox, and keycard acknowledgements.

CREATE TABLE "HotelApiKey" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "keyPrefix" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "scopes" TEXT[] NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastUsedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "HotelApiKey_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "HotelApiKey_keyHash_key" ON "HotelApiKey"("keyHash");
CREATE INDEX "HotelApiKey_organizationId_idx" ON "HotelApiKey"("organizationId");
CREATE INDEX "HotelApiKey_organizationId_isActive_idx" ON "HotelApiKey"("organizationId", "isActive");

CREATE TABLE "HotelWebhookEndpoint" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "secretEncrypted" TEXT NOT NULL,
    "secretPrefix" TEXT NOT NULL,
    "events" TEXT[] NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "HotelWebhookEndpoint_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "HotelWebhookEndpoint_organizationId_idx" ON "HotelWebhookEndpoint"("organizationId");
CREATE INDEX "HotelWebhookEndpoint_organizationId_isActive_idx" ON "HotelWebhookEndpoint"("organizationId", "isActive");

CREATE TYPE "HotelWebhookDeliveryStatus" AS ENUM ('PENDING', 'DELIVERED', 'FAILED', 'DEAD');

CREATE TABLE "HotelWebhookDelivery" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "endpointId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "payload" TEXT NOT NULL,
    "status" "HotelWebhookDeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "httpStatus" INTEGER,
    "responseSnippet" TEXT,
    "lastError" TEXT,
    "deliveredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "HotelWebhookDelivery_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "HotelWebhookDelivery_endpointId_eventId_key" ON "HotelWebhookDelivery"("endpointId", "eventId");
CREATE INDEX "HotelWebhookDelivery_organizationId_status_nextAttemptAt_idx" ON "HotelWebhookDelivery"("organizationId", "status", "nextAttemptAt");
CREATE INDEX "HotelWebhookDelivery_endpointId_createdAt_idx" ON "HotelWebhookDelivery"("endpointId", "createdAt");

ALTER TABLE "HotelWebhookDelivery" ADD CONSTRAINT "HotelWebhookDelivery_endpointId_fkey" FOREIGN KEY ("endpointId") REFERENCES "HotelWebhookEndpoint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "HotelKeycardAck" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "reservationId" TEXT NOT NULL,
    "roomNumber" TEXT,
    "action" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "vendor" TEXT,
    "vendorRef" TEXT,
    "message" TEXT,
    "clientEventId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HotelKeycardAck_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "HotelKeycardAck_organizationId_clientEventId_key" ON "HotelKeycardAck"("organizationId", "clientEventId");
CREATE INDEX "HotelKeycardAck_organizationId_reservationId_idx" ON "HotelKeycardAck"("organizationId", "reservationId");
