-- Create-only: hotel buildings, room content, and the public website builder.

CREATE TYPE "HotelBuildingServiceStatus" AS ENUM ('ACTIVE', 'OOS', 'OOO');

CREATE TABLE "HotelBuilding" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "floorsCount" INTEGER,
    "address" TEXT,
    "photoUrl" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "serviceStatus" "HotelBuildingServiceStatus" NOT NULL DEFAULT 'ACTIVE',
    "statusReason" TEXT,
    "statusFrom" DATE,
    "statusTo" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "HotelBuilding_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "HotelBuilding_organizationId_code_key" ON "HotelBuilding"("organizationId", "code");
CREATE INDEX "HotelBuilding_organizationId_idx" ON "HotelBuilding"("organizationId");
CREATE INDEX "HotelBuilding_organizationId_serviceStatus_idx" ON "HotelBuilding"("organizationId", "serviceStatus");

CREATE TABLE "HotelWebsiteConfig" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "themeJson" TEXT NOT NULL,
    "heroJson" TEXT NOT NULL,
    "blocksJson" TEXT NOT NULL,
    "restaurantSectionJson" TEXT NOT NULL,
    "otaBookingConfigJson" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "HotelWebsiteConfig_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "HotelWebsiteConfig_organizationId_key" ON "HotelWebsiteConfig"("organizationId");
CREATE UNIQUE INDEX "HotelWebsiteConfig_slug_key" ON "HotelWebsiteConfig"("slug");
CREATE INDEX "HotelWebsiteConfig_slug_idx" ON "HotelWebsiteConfig"("slug");

ALTER TABLE "RoomType" ADD COLUMN "description" TEXT;
ALTER TABLE "RoomType" ADD COLUMN "descriptionAz" TEXT;
ALTER TABLE "RoomType" ADD COLUMN "descriptionRu" TEXT;
ALTER TABLE "RoomType" ADD COLUMN "descriptionEn" TEXT;
ALTER TABLE "RoomType" ADD COLUMN "amenitiesJson" TEXT;
ALTER TABLE "RoomType" ADD COLUMN "photosJson" TEXT;
ALTER TABLE "RoomType" ADD COLUMN "buildingId" TEXT;

CREATE INDEX "RoomType_buildingId_idx" ON "RoomType"("buildingId");

ALTER TABLE "RoomType" ADD CONSTRAINT "RoomType_buildingId_fkey" FOREIGN KEY ("buildingId") REFERENCES "HotelBuilding"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Room" ADD COLUMN "buildingId" TEXT;
ALTER TABLE "Room" ADD COLUMN "heldByBuildingId" TEXT;
ALTER TABLE "Room" ADD COLUMN "descriptionAz" TEXT;
ALTER TABLE "Room" ADD COLUMN "descriptionRu" TEXT;
ALTER TABLE "Room" ADD COLUMN "descriptionEn" TEXT;
ALTER TABLE "Room" ADD COLUMN "amenitiesJson" TEXT;
ALTER TABLE "Room" ADD COLUMN "photosJson" TEXT;

CREATE INDEX "Room_buildingId_idx" ON "Room"("buildingId");
CREATE INDEX "Room_heldByBuildingId_idx" ON "Room"("heldByBuildingId");

ALTER TABLE "Room" ADD CONSTRAINT "Room_buildingId_fkey" FOREIGN KEY ("buildingId") REFERENCES "HotelBuilding"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Room" ADD CONSTRAINT "Room_heldByBuildingId_fkey" FOREIGN KEY ("heldByBuildingId") REFERENCES "HotelBuilding"("id") ON DELETE SET NULL ON UPDATE CASCADE;
