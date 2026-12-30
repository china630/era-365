-- ADR 25.2 cross-outlet transfer: kitchen/stock origin outlet on fired lines (create-only).

ALTER TABLE "ticket_lines"
  ADD COLUMN "kitchen_origin_outlet_id" TEXT;

CREATE INDEX "ticket_lines_kitchen_origin_outlet_id_idx"
  ON "ticket_lines" ("kitchen_origin_outlet_id");

UPDATE "ticket_lines" tl
SET "kitchen_origin_outlet_id" = t."outlet_id"
FROM "tickets" t
WHERE tl."ticket_id" = t."id"
  AND tl."kitchen_status" <> 'NEW'
  AND tl."kitchen_status" <> 'VOID'
  AND tl."kitchen_origin_outlet_id" IS NULL;