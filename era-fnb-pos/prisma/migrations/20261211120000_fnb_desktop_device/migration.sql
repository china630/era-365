-- F&B desktop device and printer registry (milestone 2.0). Create-only.

CREATE TYPE "FnbDesktopDeviceStatus" AS ENUM ('PENDING', 'ACTIVE', 'REVOKED');
CREATE TYPE "FnbDesktopProfile" AS ENUM ('WAITER_KIOSK', 'CASHIER', 'MANAGER', 'KDS');
CREATE TYPE "FnbDesktopPrinterKind" AS ENUM ('USB', 'NETWORK', 'SERIAL_STUB');

CREATE TABLE "fnb_desktop_devices" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "outlet_id" TEXT,
  "install_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "profile" "FnbDesktopProfile" NOT NULL DEFAULT 'CASHIER',
  "status" "FnbDesktopDeviceStatus" NOT NULL DEFAULT 'PENDING',
  "token_hash" TEXT,
  "token_pending" TEXT,
  "claim_secret_hash" TEXT,
  "token_delivered_at" TIMESTAMP(3),
  "app_version" TEXT,
  "hostname" TEXT,
  "last_seen_at" TIMESTAMP(3),
  "last_error" TEXT,
  "outbox_depth" INTEGER NOT NULL DEFAULT 0,
  "revoked_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "fnb_desktop_devices_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "fnb_desktop_devices_organization_id_install_id_key" ON "fnb_desktop_devices"("organization_id", "install_id");
CREATE INDEX "fnb_desktop_devices_organization_id_status_idx" ON "fnb_desktop_devices"("organization_id", "status");
CREATE INDEX "fnb_desktop_devices_token_hash_idx" ON "fnb_desktop_devices"("token_hash");

ALTER TABLE "fnb_desktop_devices"
  ADD CONSTRAINT "fnb_desktop_devices_outlet_id_fkey"
  FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "fnb_printers" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "outlet_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "kind" "FnbDesktopPrinterKind" NOT NULL,
  "width_mm" INTEGER NOT NULL DEFAULT 80,
  "code_page" TEXT NOT NULL DEFAULT 'CP857',
  "cutter" BOOLEAN NOT NULL DEFAULT true,
  "drawer_pin" INTEGER,
  "host" TEXT,
  "port" INTEGER,
  "print_relay_device_id" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "fnb_printers_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "fnb_printers_organization_id_outlet_id_idx" ON "fnb_printers"("organization_id", "outlet_id");

ALTER TABLE "fnb_printers"
  ADD CONSTRAINT "fnb_printers_outlet_id_fkey"
  FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
