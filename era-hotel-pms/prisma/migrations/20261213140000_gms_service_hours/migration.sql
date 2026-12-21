-- Create-only: hotel-edited GMS working window on migration settings.

ALTER TABLE "HotelMigrationSettings" ADD COLUMN "serviceHoursCheck" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "HotelMigrationSettings" ADD COLUMN "serviceTimeZone" TEXT NOT NULL DEFAULT 'Asia/Baku';
ALTER TABLE "HotelMigrationSettings" ADD COLUMN "serviceHoursJson" TEXT NOT NULL DEFAULT '{"mon":{"enabled":true,"start":"09:00","end":"18:00"},"tue":{"enabled":true,"start":"09:00","end":"18:00"},"wed":{"enabled":true,"start":"09:00","end":"18:00"},"thu":{"enabled":true,"start":"09:00","end":"18:00"},"fri":{"enabled":true,"start":"09:00","end":"18:00"},"sat":{"enabled":true,"start":"09:00","end":"13:00"},"sun":{"enabled":false,"start":"09:00","end":"13:00"}}';
