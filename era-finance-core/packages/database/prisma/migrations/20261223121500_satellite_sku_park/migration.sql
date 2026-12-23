CREATE TYPE "satellite_qty_line_park_status" AS ENUM ('PENDING', 'POSTED');

CREATE TABLE "satellite_product_sku_aliases" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "organization_id" UUID NOT NULL,
    "external_sku" VARCHAR(128) NOT NULL,
    "product_id" UUID NOT NULL,
    "source" VARCHAR(32) NOT NULL DEFAULT 'SATELLITE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "satellite_product_sku_aliases_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "satellite_qty_line_parks" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "organization_id" UUID NOT NULL,
    "status" "satellite_qty_line_park_status" NOT NULL DEFAULT 'PENDING',
    "external_sku" VARCHAR(128) NOT NULL,
    "qty" DECIMAL(19,4) NOT NULL,
    "warehouse_code" VARCHAR(64),
    "debit_account_code" VARCHAR(32) NOT NULL,
    "purpose" VARCHAR(64) NOT NULL,
    "source_kind" VARCHAR(32) NOT NULL,
    "source_reference" VARCHAR(128) NOT NULL,
    "line_key" VARCHAR(256) NOT NULL,
    "business_date" VARCHAR(10),
    "hotel_day_document_id" UUID,
    "correlation_id" VARCHAR(128),
    "context_json" JSONB,
    "posted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "satellite_qty_line_parks_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "satellite_sku_alias_org_sku_uidx" ON "satellite_product_sku_aliases"("organization_id", "external_sku");
CREATE INDEX "satellite_product_sku_aliases_organization_id_product_id_idx" ON "satellite_product_sku_aliases"("organization_id", "product_id");

CREATE UNIQUE INDEX "satellite_qty_park_org_line_uidx" ON "satellite_qty_line_parks"("organization_id", "line_key");
CREATE INDEX "satellite_qty_line_parks_organization_id_status_external_sku_idx" ON "satellite_qty_line_parks"("organization_id", "status", "external_sku");

ALTER TABLE "satellite_product_sku_aliases" ADD CONSTRAINT "satellite_product_sku_aliases_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "satellite_product_sku_aliases" ADD CONSTRAINT "satellite_product_sku_aliases_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "satellite_qty_line_parks" ADD CONSTRAINT "satellite_qty_line_parks_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "satellite_qty_line_parks" ADD CONSTRAINT "satellite_qty_line_parks_hotel_day_document_id_fkey" FOREIGN KEY ("hotel_day_document_id") REFERENCES "hotel_day_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;