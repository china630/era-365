-- Additive paid doctor-visit window. Existing visits stay valid with null context.

DO $$ BEGIN
  CREATE TYPE "VisitContext" AS ENUM ('STANDALONE', 'WITH_TREATMENT', 'ADDITIONAL_IN_COURSE');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "PaidVisitEntitlementMode" AS ENUM ('UNLIMITED_WINDOW', 'SINGLE_VISIT_WINDOW');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "PaidVisitEntitlementStatus" AS ENUM ('ACTIVE', 'EXPIRED', 'REVOKED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "paid_visit_validity_days" INTEGER NOT NULL DEFAULT 30;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "paid_visit_default_mode" "PaidVisitEntitlementMode" NOT NULL DEFAULT 'UNLIMITED_WINDOW';

ALTER TABLE "Visit" ADD COLUMN IF NOT EXISTS "visit_context" "VisitContext";
ALTER TABLE "Visit" ADD COLUMN IF NOT EXISTS "entitlement_id" TEXT;

CREATE TABLE IF NOT EXISTS "paid_visit_entitlement" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "patient_ref_id" TEXT NOT NULL,
  "practitioner_id" TEXT NOT NULL,
  "service_code" TEXT NOT NULL,
  "source_visit_id" TEXT NOT NULL,
  "clinical_episode_id" TEXT,
  "mode" "PaidVisitEntitlementMode" NOT NULL DEFAULT 'UNLIMITED_WINDOW',
  "valid_from" TIMESTAMP(3) NOT NULL,
  "valid_until" TIMESTAMP(3) NOT NULL,
  "status" "PaidVisitEntitlementStatus" NOT NULL DEFAULT 'ACTIVE',
  "used_visits_count" INTEGER NOT NULL DEFAULT 0,
  "amount_net" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "paid_visit_entitlement_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "paid_visit_entitlement_source_visit_id_key" ON "paid_visit_entitlement"("source_visit_id");
CREATE INDEX IF NOT EXISTS "paid_visit_entitlement_org_patient_doctor_status_idx" ON "paid_visit_entitlement"("organization_id", "patient_ref_id", "practitioner_id", "status");
CREATE INDEX IF NOT EXISTS "paid_visit_entitlement_organization_id_status_valid_until_idx" ON "paid_visit_entitlement"("organization_id", "status", "valid_until");
CREATE INDEX IF NOT EXISTS "paid_visit_entitlement_clinical_episode_id_idx" ON "paid_visit_entitlement"("clinical_episode_id");
CREATE INDEX IF NOT EXISTS "Visit_entitlement_id_idx" ON "Visit"("entitlement_id");

DO $$ BEGIN
  ALTER TABLE "paid_visit_entitlement" ADD CONSTRAINT "paid_visit_entitlement_patient_ref_id_fkey" FOREIGN KEY ("patient_ref_id") REFERENCES "PatientRef"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "paid_visit_entitlement" ADD CONSTRAINT "paid_visit_entitlement_practitioner_id_fkey" FOREIGN KEY ("practitioner_id") REFERENCES "Practitioner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "paid_visit_entitlement" ADD CONSTRAINT "paid_visit_entitlement_source_visit_id_fkey" FOREIGN KEY ("source_visit_id") REFERENCES "Visit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "paid_visit_entitlement" ADD CONSTRAINT "paid_visit_entitlement_clinical_episode_id_fkey" FOREIGN KEY ("clinical_episode_id") REFERENCES "ClinicalEpisode"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "Visit" ADD CONSTRAINT "Visit_entitlement_id_fkey" FOREIGN KEY ("entitlement_id") REFERENCES "paid_visit_entitlement"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
