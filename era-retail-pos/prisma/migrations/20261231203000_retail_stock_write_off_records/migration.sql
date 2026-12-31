CREATE TYPE "RetailStockWriteOffStatus" AS ENUM ('PENDING', 'POSTED', 'CANCELLED', 'LEGACY_PAY_MARKED');

CREATE TABLE "retail_stock_write_off_records" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "receipt_id" TEXT NOT NULL,
    "receipt_line_id" TEXT NOT NULL,
    "sku" VARCHAR(128) NOT NULL,
    "qty" DECIMAL(12,3) NOT NULL,
    "status" "RetailStockWriteOffStatus" NOT NULL DEFAULT 'PENDING',
    "posted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "retail_stock_write_off_records_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "retail_stock_write_off_records_organization_id_receipt_line_id_key" ON "retail_stock_write_off_records"("organization_id", "receipt_line_id");
CREATE INDEX "retail_stock_write_off_records_organization_id_receipt_id_status_idx" ON "retail_stock_write_off_records"("organization_id", "receipt_id", "status");