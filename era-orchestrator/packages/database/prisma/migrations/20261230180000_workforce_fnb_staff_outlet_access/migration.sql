-- CreateTable
CREATE TABLE "workforce_fnb_staff_outlet_access" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "organization_id" UUID NOT NULL,
    "employment_id" UUID NOT NULL,
    "commercial_outlet_id" UUID NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by_user_id" UUID,

    CONSTRAINT "workforce_fnb_staff_outlet_access_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "workforce_fnb_staff_outlet_access_organization_id_employmen_key" ON "workforce_fnb_staff_outlet_access"("organization_id", "employment_id", "commercial_outlet_id");

-- CreateIndex
CREATE INDEX "workforce_fnb_staff_outlet_access_organization_id_employmen_idx" ON "workforce_fnb_staff_outlet_access"("organization_id", "employment_id");

-- AddForeignKey
ALTER TABLE "workforce_fnb_staff_outlet_access" ADD CONSTRAINT "workforce_fnb_staff_outlet_access_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workforce_fnb_staff_outlet_access" ADD CONSTRAINT "workforce_fnb_staff_outlet_access_employment_id_fkey" FOREIGN KEY ("employment_id") REFERENCES "workforce_employments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workforce_fnb_staff_outlet_access" ADD CONSTRAINT "workforce_fnb_staff_outlet_access_commercial_outlet_id_fkey" FOREIGN KEY ("commercial_outlet_id") REFERENCES "commercial_outlets"("id") ON DELETE CASCADE ON UPDATE CASCADE;