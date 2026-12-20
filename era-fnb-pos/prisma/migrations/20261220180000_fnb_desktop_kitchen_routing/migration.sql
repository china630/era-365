-- F&B desktop kitchen routing and print-job idempotency (milestone 2.3). Create-only.

ALTER TABLE "ticket_lines" ADD COLUMN "served_at" TIMESTAMP(3);

ALTER TABLE "print_jobs" ADD COLUMN "client_print_job_id" TEXT;
ALTER TABLE "print_jobs" ADD COLUMN "fnb_printer_id" TEXT;
ALTER TABLE "print_jobs" ADD COLUMN "relay_device_id" TEXT;
ALTER TABLE "print_jobs" ADD COLUMN "relay_status" TEXT;

CREATE UNIQUE INDEX "print_jobs_organization_id_client_print_job_id_key" ON "print_jobs"("organization_id", "client_print_job_id");

CREATE TABLE "fnb_print_routes" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "outlet_id" TEXT NOT NULL,
  "document_type" TEXT NOT NULL,
  "station" TEXT,
  "category_id" TEXT,
  "printer_id" TEXT NOT NULL,
  "copies" INTEGER NOT NULL DEFAULT 1,
  "hall_id" TEXT,
  "device_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "fnb_print_routes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "fnb_print_routes_organization_id_outlet_id_idx" ON "fnb_print_routes"("organization_id", "outlet_id");

ALTER TABLE "fnb_print_routes"
  ADD CONSTRAINT "fnb_print_routes_outlet_id_fkey"
  FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "fnb_print_routes"
  ADD CONSTRAINT "fnb_print_routes_printer_id_fkey"
  FOREIGN KEY ("printer_id") REFERENCES "fnb_printers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
