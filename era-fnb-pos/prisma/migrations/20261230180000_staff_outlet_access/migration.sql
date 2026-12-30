-- CreateTable
CREATE TABLE "staff_outlet_access" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "staff_id" TEXT NOT NULL,
    "outlet_id" TEXT NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "cp_revision" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "staff_outlet_access_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "staff_outlet_access_organization_id_staff_id_outlet_id_key" ON "staff_outlet_access"("organization_id", "staff_id", "outlet_id");

-- CreateIndex
CREATE INDEX "staff_outlet_access_organization_id_staff_id_idx" ON "staff_outlet_access"("organization_id", "staff_id");

-- CreateIndex
CREATE INDEX "staff_outlet_access_organization_id_outlet_id_idx" ON "staff_outlet_access"("organization_id", "outlet_id");

-- AddForeignKey
ALTER TABLE "staff_outlet_access" ADD CONSTRAINT "staff_outlet_access_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_rosters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_outlet_access" ADD CONSTRAINT "staff_outlet_access_outlet_id_fkey" FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: one primary assignment per roster row that already has outlet_id
INSERT INTO "staff_outlet_access" ("id", "organization_id", "staff_id", "outlet_id", "is_primary", "cp_revision", "created_at", "updated_at")
SELECT
  'moa_' || substr(md5("organization_id" || ':' || "id" || ':' || "outlet_id"), 1, 24),
  "organization_id",
  "id",
  "outlet_id",
  true,
  0,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "staff_rosters"
WHERE "outlet_id" IS NOT NULL
ON CONFLICT ("organization_id", "staff_id", "outlet_id") DO NOTHING;