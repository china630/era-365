-- Group hold (calendar reserve). Create-only; do not apply from this change.

CREATE TYPE "GroupHoldScope" AS ENUM ('ALL_PROCEDURES', 'PROCEDURE_TYPES', 'RESOURCES');
CREATE TYPE "GroupHoldMode" AS ENUM ('FULL_BLOCK', 'RESERVE_N');
CREATE TYPE "GroupHoldStatus" AS ENUM ('DRAFT', 'ACTIVE', 'RELEASED');

CREATE TABLE "group_holds" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "group_code" TEXT NOT NULL,
    "date_from" DATE NOT NULL,
    "date_to" DATE NOT NULL,
    "windows_json" JSONB NOT NULL,
    "scope" "GroupHoldScope" NOT NULL,
    "procedure_type_ids" JSONB NOT NULL DEFAULT '[]',
    "resource_ids" JSONB NOT NULL DEFAULT '[]',
    "mode" "GroupHoldMode" NOT NULL,
    "reserve_count" INTEGER,
    "auto_release_hours" INTEGER,
    "status" "GroupHoldStatus" NOT NULL DEFAULT 'ACTIVE',
    "released_at" TIMESTAMP(3),
    "created_by_user_id" TEXT,
    "updated_by_user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "group_holds_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "group_holds_organizationId_status_date_from_date_to_idx" ON "group_holds"("organizationId", "status", "date_from", "date_to");
CREATE INDEX "group_holds_organizationId_group_code_idx" ON "group_holds"("organizationId", "group_code");

CREATE TABLE "group_hold_placements" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "group_hold_id" TEXT NOT NULL,
    "global_person_id" TEXT,
    "patient_ref_id" TEXT,
    "display_name" TEXT NOT NULL,
    "hotel_reservation_id" TEXT,
    "resource_id" TEXT,
    "procedure_type_id" TEXT,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "group_hold_placements_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "group_hold_placements_organizationId_group_hold_id_idx" ON "group_hold_placements"("organizationId", "group_hold_id");
CREATE INDEX "group_hold_placements_organizationId_starts_at_idx" ON "group_hold_placements"("organizationId", "starts_at");

ALTER TABLE "group_hold_placements" ADD CONSTRAINT "group_hold_placements_group_hold_id_fkey" FOREIGN KEY ("group_hold_id") REFERENCES "group_holds"("id") ON DELETE CASCADE ON UPDATE CASCADE;
