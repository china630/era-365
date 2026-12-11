-- Daily rate restrictions on the existing price cell.
-- Existing amounts stay required in data (column becomes nullable so a
-- restriction can be stored before a price exists). No row is deleted.

ALTER TABLE "RoomTypeRate" ADD COLUMN IF NOT EXISTS "minStayArrival" INTEGER;
ALTER TABLE "RoomTypeRate" ADD COLUMN IF NOT EXISTS "minStayThrough" INTEGER;
ALTER TABLE "RoomTypeRate" ADD COLUMN IF NOT EXISTS "maxStay" INTEGER;
ALTER TABLE "RoomTypeRate" ADD COLUMN IF NOT EXISTS "closedToArrival" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "RoomTypeRate" ADD COLUMN IF NOT EXISTS "closedToDeparture" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "RoomTypeRate" ADD COLUMN IF NOT EXISTS "stopSell" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "RoomTypeRate" ALTER COLUMN "amount" DROP NOT NULL;
