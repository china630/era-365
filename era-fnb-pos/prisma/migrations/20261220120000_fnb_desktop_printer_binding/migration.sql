-- F&B desktop local USB printer binding (milestone 2.1). Create-only.

CREATE TABLE "fnb_printer_bindings" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "outlet_id" TEXT NOT NULL,
  "device_id" TEXT NOT NULL,
  "printer_id" TEXT NOT NULL,
  "windows_printer_name" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "fnb_printer_bindings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "fnb_printer_bindings_device_id_key" ON "fnb_printer_bindings"("device_id");
CREATE INDEX "fnb_printer_bindings_organization_id_outlet_id_idx" ON "fnb_printer_bindings"("organization_id", "outlet_id");

ALTER TABLE "fnb_printer_bindings"
  ADD CONSTRAINT "fnb_printer_bindings_outlet_id_fkey"
  FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "fnb_printer_bindings"
  ADD CONSTRAINT "fnb_printer_bindings_device_id_fkey"
  FOREIGN KEY ("device_id") REFERENCES "fnb_desktop_devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "fnb_printer_bindings"
  ADD CONSTRAINT "fnb_printer_bindings_printer_id_fkey"
  FOREIGN KEY ("printer_id") REFERENCES "fnb_printers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
