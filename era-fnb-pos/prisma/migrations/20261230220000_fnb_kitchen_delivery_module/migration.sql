-- Follow-up to 20261230180000: set kitchen_delivery_mode from kitchen module + printers.
-- orgHasKitchenModule (src/lib/kitchen-delivery-mode.ts / fnbKitchenOn):
--   kitchen is on when the org is unmetered full F&B (edition <> 'kafe' AND active_modules empty)
--   OR active_modules contains 'fnb_kitchen_kds'. Missing profile → kitchen on (same as the TS catch).
-- cap_till is recorded in comments as the till capability; delivery uses kitchen module + active printers
-- per spec §23.3.1a (SCREEN / PRINT / BOTH / UNSET). Does not keep PRODUCTION_DEVIATION_PR3 SCREEN
-- for till outlets that have neither kitchen module nor printers.

WITH resolved AS (
  SELECT
    o."id" AS outlet_id,
    CASE
      WHEN p."organization_id" IS NULL THEN TRUE
      WHEN NOT (
        lower(p."edition") = 'kafe'
        OR COALESCE(array_length(p."active_modules", 1), 0) > 0
      ) THEN TRUE
      WHEN 'fnb_kitchen_kds' = ANY (p."active_modules") THEN TRUE
      ELSE FALSE
    END AS has_kitchen,
    EXISTS (
      SELECT 1
      FROM "fnb_printers" AS pr
      WHERE pr."outlet_id" = o."id"
        AND pr."active" = TRUE
    ) AS has_printer
  FROM "outlets" AS o
  LEFT JOIN "fnb_org_profiles" AS p
    ON p."organization_id" = o."organization_id"
)
UPDATE "outlets" AS o
SET "kitchen_delivery_mode" = CASE
  WHEN r.has_kitchen AND r.has_printer THEN 'BOTH'::"KitchenDeliveryMode"
  WHEN r.has_kitchen THEN 'SCREEN'::"KitchenDeliveryMode"
  WHEN r.has_printer THEN 'PRINT'::"KitchenDeliveryMode"
  ELSE 'UNSET'::"KitchenDeliveryMode"
END
FROM resolved AS r
WHERE o."id" = r.outlet_id
  AND o."kitchen_delivery_mode" <> 'UNSET'::"KitchenDeliveryMode";
