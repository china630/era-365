-- PR 3: unified kitchen fire, delivery mode, waiter notifications (create-only).

CREATE TYPE "KitchenDeliveryMode" AS ENUM ('UNSET', 'SCREEN', 'PRINT', 'BOTH');

ALTER TABLE "outlets"
  ADD COLUMN "kitchen_delivery_mode" "KitchenDeliveryMode" NOT NULL DEFAULT 'UNSET';

CREATE TABLE "kitchen_fire_batches" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "ticket_id" TEXT NOT NULL,
  "course_number" INTEGER,
  "delivery_mode" "KitchenDeliveryMode" NOT NULL,
  "idempotency_key" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "kitchen_fire_batches_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "kitchen_fire_batches_organization_id_idempotency_key_key"
  ON "kitchen_fire_batches"("organization_id", "idempotency_key");
CREATE INDEX "kitchen_fire_batches_organization_id_ticket_id_idx"
  ON "kitchen_fire_batches"("organization_id", "ticket_id");

ALTER TABLE "ticket_lines"
  ADD COLUMN "fired_at" TIMESTAMP(3),
  ADD COLUMN "in_prep_at" TIMESTAMP(3),
  ADD COLUMN "done_at" TIMESTAMP(3),
  ADD COLUMN "kitchen_fire_batch_id" TEXT;

CREATE INDEX "ticket_lines_kitchen_fire_batch_id_idx" ON "ticket_lines"("kitchen_fire_batch_id");

CREATE TABLE "fnb_waiter_notifications" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "outlet_id" TEXT NOT NULL,
  "ticket_id" TEXT NOT NULL,
  "line_id" TEXT NOT NULL,
  "kind" TEXT NOT NULL DEFAULT 'LINE_READY',
  "payload" JSONB,
  "read_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "fnb_waiter_notifications_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "fnb_waiter_notifications_organization_id_outlet_id_created_at_idx"
  ON "fnb_waiter_notifications"("organization_id", "outlet_id", "created_at");
CREATE INDEX "fnb_waiter_notifications_line_id_idx" ON "fnb_waiter_notifications"("line_id");

-- Preserve current behaviour: outlets with kitchen printers → BOTH; till outlets without → SCREEN.
UPDATE "outlets" AS o
SET "kitchen_delivery_mode" = 'BOTH'
WHERE EXISTS (
  SELECT 1 FROM "fnb_printers" AS p
  WHERE p."outlet_id" = o."id" AND p."active" = true
)
AND o."cap_till" = true;

UPDATE "outlets" AS o
SET "kitchen_delivery_mode" = 'PRINT'
WHERE o."kitchen_delivery_mode" = 'UNSET'
  AND EXISTS (
    SELECT 1 FROM "fnb_printers" AS p
    WHERE p."outlet_id" = o."id" AND p."active" = true
  )
  AND o."cap_till" = false;

UPDATE "outlets" AS o
SET "kitchen_delivery_mode" = 'SCREEN'
WHERE o."kitchen_delivery_mode" = 'UNSET'
  AND o."cap_till" = true;

-- PRODUCTION_DEVIATION_PR3 (owner confirmation pending, isolated here — do not replicate elsewhere):
-- Spec §23.3.1a would leave outlets with neither kitchen module nor active fnb_printers as UNSET until fire.
-- For existing till outlets with zero printers at migrate time, SCREEN preserves today’s behaviour (fire marks lines only).
-- New outlets after deploy still start UNSET and resolve at fire via inferDefaultKitchenDeliveryMode().