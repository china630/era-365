-- Apply spec §23.3.1a to every outlet, including rows left UNSET or set by 20261230180000
-- before 20261230220000 ran. Same rules as 20261230220000_fnb_kitchen_delivery_module.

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
WHERE o."id" = r.outlet_id;