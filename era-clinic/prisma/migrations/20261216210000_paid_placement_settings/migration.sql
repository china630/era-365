-- Additive defaults. Existing rows stay AUTO / false. No data rewrite.

CREATE TYPE "PaidPlacementMode" AS ENUM ('AUTO', 'DAY_MANUAL', 'DAY_TIME_MANUAL');

ALTER TABLE "Tenant"
  ADD COLUMN "paid_placement_mode" "PaidPlacementMode" NOT NULL DEFAULT 'AUTO';

ALTER TABLE "ProcedureType"
  ADD COLUMN "allow_paid_same_day_repeat" BOOLEAN NOT NULL DEFAULT false;
