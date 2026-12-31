-- CreateEnum
CREATE TYPE "FnbStockWriteOffStatus" AS ENUM ('PENDING', 'NEEDS_SKU_MAPPING', 'POSTED', 'POSTED_LOCAL', 'POST_FAILED', 'CANCELLED', 'LEGACY_PAY_MARKED');

-- CreateTable
CREATE TABLE "fnb_stock_write_off_records" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "ticket_line_id" TEXT NOT NULL,
    "ticket_id" TEXT NOT NULL,
    "kitchen_outlet_id" TEXT NOT NULL,
    "warehouse_code" TEXT,
    "sku" TEXT,
    "resolved_sku" VARCHAR(128),
    "qty" DECIMAL(12,3) NOT NULL,
    "description" VARCHAR(500) NOT NULL,
    "purpose" VARCHAR(32) NOT NULL DEFAULT 'sale',
    "business_date" DATE NOT NULL,
    "status" "FnbStockWriteOffStatus" NOT NULL DEFAULT 'PENDING',
    "posted_at" TIMESTAMP(3),
    "last_error" TEXT,
    "night_audit_run_id" VARCHAR(64),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fnb_stock_write_off_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "fnb_stock_write_off_records_organization_id_ticket_line_id_key" ON "fnb_stock_write_off_records"("organization_id", "ticket_line_id");

-- CreateIndex
CREATE INDEX "fnb_stock_write_off_records_organization_id_business_date_stat_idx" ON "fnb_stock_write_off_records"("organization_id", "business_date", "status");

-- CreateIndex
CREATE INDEX "fnb_stock_write_off_records_organization_id_ticket_id_idx" ON "fnb_stock_write_off_records"("organization_id", "ticket_id");