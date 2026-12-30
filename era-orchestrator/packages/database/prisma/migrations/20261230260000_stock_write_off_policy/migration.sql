-- CreateTable
CREATE TABLE "organization_satellite_stock_write_off_policies" (
    "organization_id" UUID NOT NULL,
    "satellite_key" VARCHAR(64) NOT NULL,
    "timing_mode" VARCHAR(24) NOT NULL DEFAULT 'DEFAULT',
    "pending_timing_mode" VARCHAR(24),
    "pending_effective_on" DATE,
    "updated_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "organization_satellite_stock_write_off_policies_pkey" PRIMARY KEY ("organization_id","satellite_key")
);

-- AddForeignKey
ALTER TABLE "organization_satellite_stock_write_off_policies" ADD CONSTRAINT "organization_satellite_stock_write_off_policies_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;