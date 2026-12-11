-- LisCodeMap dictionary fields (create-only). Do not apply automatically.
ALTER TABLE "lis_code_map" ADD COLUMN IF NOT EXISTS "device_name" TEXT;
ALTER TABLE "lis_code_map" ADD COLUMN IF NOT EXISTS "device_unit" TEXT;
ALTER TABLE "lis_code_map" ADD COLUMN IF NOT EXISTS "needs_review" BOOLEAN NOT NULL DEFAULT false;

-- TRIG reference range was mg/dL text/200 on a mmol/L analyte; store ≈1.7 mmol/L (200/88.57).
UPDATE "analyte_dictionary"
SET
  "ref_min" = '0',
  "ref_max" = '1.7',
  "bound_kind" = 'UPPER_ONLY',
  "norm_text_en" = '≤1.7 mmol/L',
  "norm_text_ru" = '≤1.7 ммоль/л',
  "norm_text_az" = '≤1.7 mmol/L',
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "code" = 'TRIG';

UPDATE "analyte_dictionary"
SET
  "bound_kind" = 'UPPER_ONLY',
  "norm_text_en" = '≤5.2 mmol/L',
  "norm_text_ru" = '≤5.2 ммоль/л',
  "norm_text_az" = '≤5.2 mmol/L',
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "code" = 'CHOL';

-- New catalog analytes required by complete device templates.
INSERT INTO "analyte_dictionary" ("id", "code", "unit", "label_en", "label_ru", "label_az", "value_type", "active", "createdAt", "updatedAt")
SELECT 'adict-TBA', 'TBA', 'µmol/L', 'Total bile acids', 'Общие желчные кислоты', 'Ümumi öd turşuları', 'NUMERIC', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "analyte_dictionary" WHERE "code" = 'TBA');

INSERT INTO "analyte_dictionary" ("id", "code", "unit", "label_en", "label_ru", "label_az", "value_type", "active", "createdAt", "updatedAt")
SELECT 'adict-PREALB', 'PREALB', 'mg/L', 'Prealbumin', 'Преальбумин', 'Prealbumin', 'NUMERIC', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "analyte_dictionary" WHERE "code" = 'PREALB');

INSERT INTO "analyte_dictionary" ("id", "code", "unit", "label_en", "label_ru", "label_az", "value_type", "active", "createdAt", "updatedAt")
SELECT 'adict-AFU', 'AFU', 'U/L', 'α-L-fucosidase', 'α-L-фукозидаза', 'α-L-fukozidaza', 'NUMERIC', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "analyte_dictionary" WHERE "code" = 'AFU');

INSERT INTO "analyte_dictionary" ("id", "code", "unit", "label_en", "label_ru", "label_az", "value_type", "active", "createdAt", "updatedAt")
SELECT 'adict-NT5', 'NT5', 'U/L', '5''-Nucleotidase', '5''-Нуклеотидаза', '5''-Nukleotidaza', 'NUMERIC', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "analyte_dictionary" WHERE "code" = 'NT5');

INSERT INTO "analyte_dictionary" ("id", "code", "unit", "label_en", "label_ru", "label_az", "value_type", "active", "createdAt", "updatedAt")
SELECT 'adict-MALB', 'MALB', 'mg/L', 'Microalbumin', 'Микроальбумин', 'Mikroalbumin', 'NUMERIC', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "analyte_dictionary" WHERE "code" = 'MALB');

INSERT INTO "analyte_dictionary" ("id", "code", "unit", "label_en", "label_ru", "label_az", "value_type", "active", "createdAt", "updatedAt")
SELECT 'adict-B2MG', 'B2MG', 'mg/L', 'β2-Microglobulin', 'β2-микроглобулин', 'β2-mikroqlobulin', 'NUMERIC', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "analyte_dictionary" WHERE "code" = 'B2MG');

INSERT INTO "analyte_dictionary" ("id", "code", "unit", "label_en", "label_ru", "label_az", "value_type", "active", "createdAt", "updatedAt")
SELECT 'adict-RBP', 'RBP', 'mg/L', 'Retinol-binding protein', 'Ретинол-связывающий белок', 'Retinol-birləşdirən zülal', 'NUMERIC', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "analyte_dictionary" WHERE "code" = 'RBP');

INSERT INTO "analyte_dictionary" ("id", "code", "unit", "label_en", "label_ru", "label_az", "value_type", "active", "createdAt", "updatedAt")
SELECT 'adict-FRUC', 'FRUC', 'µmol/L', 'Fructosamine', 'Фруктозамин', 'Fruktozamin', 'NUMERIC', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "analyte_dictionary" WHERE "code" = 'FRUC');

INSERT INTO "analyte_dictionary" ("id", "code", "unit", "label_en", "label_ru", "label_az", "value_type", "active", "createdAt", "updatedAt")
SELECT 'adict-BHB', 'BHB', 'mmol/L', 'β-Hydroxybutyrate', 'β-гидроксибутират', 'β-hidroksibutirat', 'NUMERIC', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "analyte_dictionary" WHERE "code" = 'BHB');

INSERT INTO "analyte_dictionary" ("id", "code", "unit", "label_en", "label_ru", "label_az", "value_type", "active", "createdAt", "updatedAt")
SELECT 'adict-TPUC', 'TPUC', 'g/L', 'Total protein (urine/CSF)', 'Общий белок (моча/ликвор)', 'Ümumi zülal (sidik/likvor)', 'NUMERIC', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "analyte_dictionary" WHERE "code" = 'TPUC');

INSERT INTO "analyte_dictionary" ("id", "code", "unit", "label_en", "label_ru", "label_az", "value_type", "active", "createdAt", "updatedAt")
SELECT 'adict-TNT', 'TNT', 'ng/mL', 'Troponin T', 'Тропонин T', 'Troponin T', 'NUMERIC', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "analyte_dictionary" WHERE "code" = 'TNT');

INSERT INTO "analyte_dictionary" ("id", "code", "unit", "label_en", "label_ru", "label_az", "value_type", "active", "createdAt", "updatedAt")
SELECT 'adict-HFABP', 'HFABP', 'ng/mL', 'Heart-type fatty acid-binding protein', 'Сердечный белок, связывающий жирные кислоты', 'Ürək tipli yağ turşusu birləşdirən zülal', 'NUMERIC', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "analyte_dictionary" WHERE "code" = 'HFABP');

INSERT INTO "analyte_dictionary" ("id", "code", "unit", "label_en", "label_ru", "label_az", "value_type", "active", "createdAt", "updatedAt")
SELECT 'adict-NGAL', 'NGAL', 'ng/mL', 'NGAL', 'NGAL', 'NGAL', 'NUMERIC', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "analyte_dictionary" WHERE "code" = 'NGAL');

INSERT INTO "analyte_dictionary" ("id", "code", "unit", "label_en", "label_ru", "label_az", "value_type", "active", "createdAt", "updatedAt")
SELECT 'adict-IGE', 'IGE', 'IU/mL', 'Immunoglobulin E', 'Иммуноглобулин E', 'İmmunoqlobulin E', 'NUMERIC', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "analyte_dictionary" WHERE "code" = 'IGE');

INSERT INTO "analyte_dictionary" ("id", "code", "unit", "label_en", "label_ru", "label_az", "value_type", "active", "createdAt", "updatedAt")
SELECT 'adict-IFOB', 'IFOB', NULL, 'Fecal occult blood', 'Скрытая кровь в кале', 'Nəcisdə gizli qan', 'QUALITATIVE', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "analyte_dictionary" WHERE "code" = 'IFOB');

INSERT INTO "analyte_dictionary" ("id", "code", "unit", "label_en", "label_ru", "label_az", "value_type", "active", "createdAt", "updatedAt")
SELECT 'adict-LPPLA2', 'LPPLA2', 'ng/mL', 'Lp-PLA2', 'Lp-PLA2', 'Lp-PLA2', 'NUMERIC', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "analyte_dictionary" WHERE "code" = 'LPPLA2');

INSERT INTO "analyte_dictionary" ("id", "code", "unit", "label_en", "label_ru", "label_az", "value_type", "active", "createdAt", "updatedAt")
SELECT 'adict-ST2', 'ST2', 'ng/mL', 'ST2', 'ST2', 'ST2', 'NUMERIC', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "analyte_dictionary" WHERE "code" = 'ST2');

INSERT INTO "analyte_dictionary" ("id", "code", "unit", "label_en", "label_ru", "label_az", "value_type", "active", "createdAt", "updatedAt")
SELECT 'adict-S100B', 'S100B', 'ng/mL', 'S100-β', 'S100-β', 'S100-β', 'NUMERIC', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "analyte_dictionary" WHERE "code" = 'S100B');

