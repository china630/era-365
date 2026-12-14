-- Generic consumable BOM, usage journal, and per-org delivery mode. Additive only.
ALTER TABLE "clinic_cutover_policy"
  ADD COLUMN IF NOT EXISTS "consumable_delivery_mode" TEXT NOT NULL DEFAULT 'AUTO';

CREATE TABLE IF NOT EXISTS "service_consumable_line" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "service_kind" TEXT NOT NULL,
  "service_id" TEXT NOT NULL,
  "sku" TEXT NOT NULL,
  "finance_product_id" TEXT,
  "qty" DECIMAL(19,4) NOT NULL DEFAULT 1,
  "loss_coefficient" DECIMAL(19,6) NOT NULL DEFAULT 0,
  "basis" TEXT NOT NULL DEFAULT 'PER_SERVICE',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "service_consumable_line_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "service_consumable_line_organization_id_service_kind_service_id_sku_key"
  ON "service_consumable_line"("organization_id", "service_kind", "service_id", "sku");
CREATE INDEX IF NOT EXISTS "service_consumable_line_organization_id_service_kind_service_id_idx"
  ON "service_consumable_line"("organization_id", "service_kind", "service_id");

CREATE TABLE IF NOT EXISTS "consumable_usage" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "service_kind" TEXT NOT NULL,
  "service_id" TEXT NOT NULL,
  "source_entity_type" TEXT NOT NULL,
  "source_entity_id" TEXT NOT NULL,
  "sku" TEXT NOT NULL,
  "qty" DECIMAL(19,4) NOT NULL,
  "basis" TEXT NOT NULL DEFAULT 'PER_SERVICE',
  "delivery_mode" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'RECORDED',
  "business_date" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "consumable_usage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "consumable_usage_idempotency_key_key"
  ON "consumable_usage"("idempotency_key");
CREATE INDEX IF NOT EXISTS "consumable_usage_organization_id_source_entity_type_source_entity_id_idx"
  ON "consumable_usage"("organization_id", "source_entity_type", "source_entity_id");
