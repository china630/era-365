-- Shared hard-series rhythm key. Nullable, no backfill: existing series stay independent
-- until an operator sets rhythm_group.
ALTER TABLE "procedure_day_series" ADD COLUMN "rhythm_group" TEXT;
