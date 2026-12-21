-- LIS 0.5.2 device-type registry. Additive: new table, nullable columns, no rewrite of listener config.

CREATE TABLE IF NOT EXISTS "lis_device_type" (
    "id" TEXT NOT NULL,
    "vendor" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "driver" TEXT NOT NULL,
    "protocol" TEXT NOT NULL,
    "template_key" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "lis_device_type_pkey" PRIMARY KEY ("id")
);

INSERT INTO "lis_device_type" ("id", "vendor", "model", "driver", "protocol", "template_key", "active", "created_at", "updated_at")
VALUES
    ('orphee.mythic18', 'Orphee', 'Mythic 18', 'mythic-c2', 'mythic-c2', 'orphee.mythic18', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('mindray.bc-6000', 'Mindray', 'BC-6000', 'hl7-generic', 'HL7', NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('mindray.bs-series', 'Mindray', 'BS-240Pro', 'hl7-generic', 'HL7', 'mindray.bs-series', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('wondfo.finecare-plus', 'Wondfo', 'Finecare Plus', 'hl7-generic', 'HL7', NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('wondfo.finecare-fs114', 'Wondfo', 'Finecare FS-114', 'hl7-generic', 'HL7', 'wondfo.finecare-fs114', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('abbott.alinity', 'Abbott', 'Alinity', 'astm', 'ASTM', NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('abbott.architect', 'Abbott', 'Architect', 'astm', 'ASTM', NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('beckman.dxi', 'Beckman', 'DxI', 'astm', 'ASTM', NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('biorad.d-10', 'Bio-Rad', 'D-10', 'astm', 'ASTM', NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('roche.cobas-6000', 'Roche', 'cobas 6000', 'astm', 'ASTM', NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('roche.cobas-e411', 'Roche', 'cobas e 411', 'astm', 'ASTM', NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('siemens.immulite-2000', 'Siemens', 'Immulite 2000', 'astm', 'ASTM', NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('snibe.maglumi', 'Snibe', 'Maglumi', 'astm', 'ASTM', NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('sysmex.cs-2500', 'Sysmex', 'CS-2500', 'astm', 'ASTM', NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('sysmex.xn-l', 'Sysmex', 'XN-L', 'astm', 'ASTM', NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

ALTER TABLE "lis_device" ADD COLUMN IF NOT EXISTS "device_type_id" TEXT;
CREATE INDEX IF NOT EXISTS "lis_device_device_type_id_idx" ON "lis_device"("device_type_id");
DO $$ BEGIN
    ALTER TABLE "lis_device"
        ADD CONSTRAINT "lis_device_device_type_id_fkey"
        FOREIGN KEY ("device_type_id") REFERENCES "lis_device_type"("id")
        ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "instrument_analyte_alias" ADD COLUMN IF NOT EXISTS "device_type_id" TEXT;
CREATE INDEX IF NOT EXISTS "instrument_analyte_alias_device_type_id_idx" ON "instrument_analyte_alias"("device_type_id");
DO $$ BEGIN
    ALTER TABLE "instrument_analyte_alias"
        ADD CONSTRAINT "instrument_analyte_alias_device_type_id_fkey"
        FOREIGN KEY ("device_type_id") REFERENCES "lis_device_type"("id")
        ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- Point existing glossary rows at the dictionary. Does not change analyte codes except the Mythic GRA spec fix below.
UPDATE "instrument_analyte_alias"
SET "device_type_id" = 'orphee.mythic18', "updated_at" = CURRENT_TIMESTAMP
WHERE "device_type_id" IS NULL
  AND lower("vendor") = 'orphee'
  AND lower("model") LIKE '%mythic%';

UPDATE "instrument_analyte_alias"
SET "device_type_id" = 'mindray.bs-series', "updated_at" = CURRENT_TIMESTAMP
WHERE "device_type_id" IS NULL
  AND lower("vendor") = 'mindray'
  AND (lower("model") LIKE '%bs-240%' OR lower("model") LIKE '%bs-480%' OR lower("model") LIKE '%bs240%');

UPDATE "instrument_analyte_alias"
SET "device_type_id" = 'wondfo.finecare-fs114', "updated_at" = CURRENT_TIMESTAMP
WHERE "device_type_id" IS NULL
  AND (lower("vendor") = 'wondfo' OR lower("model") LIKE '%finecare%')
  AND lower("model") NOT LIKE '%plus%';

-- Spec §8: Mythic GRA/GRA% land on NEUT, not the proposed GRA# analyte.
UPDATE "instrument_analyte_alias"
SET "analyte_code" = 'NEUT#', "status" = 'ACTIVE', "updated_at" = CURRENT_TIMESTAMP
WHERE "device_type_id" = 'orphee.mythic18'
  AND "device_code" IN ('GRA', 'GRA#')
  AND "analyte_code" = 'GRA#';

UPDATE "instrument_analyte_alias"
SET "analyte_code" = 'NEUT%', "status" = 'ACTIVE', "updated_at" = CURRENT_TIMESTAMP
WHERE "device_type_id" = 'orphee.mythic18'
  AND "device_code" IN ('GRA%', 'GRA%')
  AND "analyte_code" = 'GRA%';

-- Existing devices keep their runtime config. Only the type id is filled.
UPDATE "lis_device"
SET "device_type_id" = 'orphee.mythic18', "updated_at" = CURRENT_TIMESTAMP
WHERE "device_type_id" IS NULL
  AND (
    lower("name") LIKE '%mythic%'
    OR lower(coalesce("model", '')) LIKE '%mythic%'
    OR lower(coalesce("protocol", '')) LIKE '%mythic%'
  );

UPDATE "lis_device"
SET "device_type_id" = 'mindray.bc-6000', "updated_at" = CURRENT_TIMESTAMP
WHERE "device_type_id" IS NULL
  AND (
    lower("name") LIKE '%bc-6000%'
    OR lower("name") LIKE '%bc-6200%'
    OR lower(coalesce("model", '')) LIKE '%bc-6000%'
  );

UPDATE "lis_device"
SET "device_type_id" = 'mindray.bs-series', "updated_at" = CURRENT_TIMESTAMP
WHERE "device_type_id" IS NULL
  AND (
    lower("name") LIKE '%mindray%'
    OR lower(coalesce("model", '')) LIKE '%bs-240%'
    OR lower(coalesce("vendor", '')) = 'mindray'
  );

UPDATE "lis_device"
SET "device_type_id" = 'wondfo.finecare-fs114', "updated_at" = CURRENT_TIMESTAMP
WHERE "device_type_id" IS NULL
  AND lower("name") NOT LIKE '%plus%'
  AND lower(coalesce("model", '')) NOT LIKE '%plus%'
  AND (
    lower("name") LIKE '%finecare%'
    OR lower(coalesce("model", '')) LIKE '%finecare%'
    OR lower(coalesce("vendor", '')) = 'wondfo'
  );
