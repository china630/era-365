-- Per-room-type channel rate mapping. Existing rows keep roomTypeId NULL
-- (legacy: one rate plan maps to every room type). No row is deleted.
ALTER TABLE "ChannelRateMapping" ADD COLUMN IF NOT EXISTS "roomTypeId" TEXT;

DROP INDEX IF EXISTS "ChannelRateMapping_channelId_ratePlanId_key";

CREATE UNIQUE INDEX IF NOT EXISTS "ChannelRateMapping_channelId_roomTypeId_ratePlanId_key"
  ON "ChannelRateMapping"("channelId", "roomTypeId", "ratePlanId");

CREATE INDEX IF NOT EXISTS "ChannelRateMapping_roomTypeId_idx"
  ON "ChannelRateMapping"("roomTypeId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ChannelRateMapping_roomTypeId_fkey'
  ) THEN
    ALTER TABLE "ChannelRateMapping"
      ADD CONSTRAINT "ChannelRateMapping_roomTypeId_fkey"
      FOREIGN KEY ("roomTypeId") REFERENCES "RoomType"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
