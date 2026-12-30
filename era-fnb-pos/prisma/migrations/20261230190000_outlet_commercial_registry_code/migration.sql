-- AlterTable
ALTER TABLE "outlets" ADD COLUMN "commercial_registry_code" TEXT;
-- Values are set only by CP materialize (commercial-outlets/upsert), not by guessing ops codes.