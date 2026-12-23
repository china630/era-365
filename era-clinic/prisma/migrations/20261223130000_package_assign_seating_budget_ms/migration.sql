-- Whole-save Saxla / assign seating wall clock (ms). ADR clinic-episode-procedure-assign-modal.
ALTER TABLE "Tenant"
  ADD COLUMN IF NOT EXISTS "package_assign_seating_budget_ms" INTEGER NOT NULL DEFAULT 60000;