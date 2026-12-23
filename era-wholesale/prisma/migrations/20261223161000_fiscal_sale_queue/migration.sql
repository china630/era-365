-- CreateTable
CREATE TABLE "fiscal_sale_queue" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "fiscal_device_id" TEXT NOT NULL,
    "document_ref" TEXT NOT NULL,
    "int_ref" TEXT NOT NULL,
    "status" VARCHAR(32) NOT NULL,
    "sale_input_json" TEXT NOT NULL,
    "result_json" TEXT,
    "prev_doc_number" TEXT,
    "last_error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fiscal_sale_queue_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "fiscal_sale_queue_organization_id_fiscal_device_id_document_ref_key" ON "fiscal_sale_queue"("organization_id", "fiscal_device_id", "document_ref");

CREATE INDEX "fiscal_sale_queue_fiscal_device_id_status_idx" ON "fiscal_sale_queue"("fiscal_device_id", "status");

CREATE INDEX "fiscal_sale_queue_organization_id_idx" ON "fiscal_sale_queue"("organization_id");