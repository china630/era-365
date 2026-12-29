#!/usr/bin/env node
/**
 * Generate migrate-*-user-ids.sql and *-dryrun.sql from Prisma schemas.
 * Run: node scripts/unified-auth/generate-migrate-sql.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.join(ROOT, "scripts/unified-auth");

function parseSchema(text) {
  const models = new Map();
  let current = null;
  let body = [];
  for (const line of text.split("\n")) {
    const m = line.match(/^model\s+(\w+)\s*\{/);
    if (m) {
      if (current) models.set(current.name, current);
      current = { name: m[1], lines: [], map: null };
      continue;
    }
    if (!current) continue;
    if (line.match(/^\}/)) {
      const mapLine = current.lines.find((l) => l.includes("@@map("));
      const mm = mapLine?.match(/@@map\("([^"]+)"\)/);
      current.map = mm ? mm[1] : null;
      models.set(current.name, current);
      current = null;
      continue;
    }
    current.lines.push(line);
  }
  return models;
}

function tableName(model) {
  if (model.map) return model.map;
  return `"${model.name}"`;
}

function fieldColumn(line) {
  const name = line.match(/^\s+(\w+)\s+/)[1];
  const mm = line.match(/@map\("([^"]+)"\)/);
  return mm ? mm[1] : name.replace(/([A-Z])/g, (_, c) => `_${c.toLowerCase()}`).replace(/^_/, "");
}

function isUserRefLine(line, userModels) {
  return userModels.some((um) => line.includes(` ${um} `) || line.includes(` ${um}?`));
}

function extractTargets(text, userModels) {
  const models = parseSchema(text);
  const fks = [];
  const scalars = [];
  for (const model of models.values()) {
    if (userModels.includes(model.name)) continue;
    const tbl = tableName(model);
    for (const line of model.lines) {
      if (line.includes("@relation(fields:") && isUserRefLine(line, userModels)) {
        const fm = line.match(/@relation\(fields:\s*\[(\w+)\]/);
        if (!fm) continue;
        const field = fm[1];
        const fieldLine = model.lines.find((l) => l.match(new RegExp(`^\\s+${field}\\s+`)));
        if (!fieldLine) continue;
        const col = fieldColumn(fieldLine);
        const uuid = fieldLine.includes("@db.Uuid");
        fks.push({ table: tbl, column: col, uuid, model: model.name, field });
      } else if (line.match(/^\s+\w+\s+String/) && !line.includes("@relation")) {
        const fm = line.match(/^\s+(\w+)\s+String/);
        const name = fm[1];
        const col = fieldColumn(line);
        const uuid = line.includes("@db.Uuid");
        if (
          (/userId$/i.test(name) || /UserId$/i.test(name)) &&
          !/tokenHash/i.test(name)
        ) {
          scalars.push({ table: tbl, column: col, uuid, model: model.name, field: name });
        } else if (
          name === "ownerId" ||
          name === "assigneeId" ||
          name === "authorId" ||
          /ByUserId$/i.test(name) ||
          /^(created|updated|deleted|invited|decided|actor|author|owner|assignee|uploaded|rated|requested|approver|inviter|invitee|mentioned|published|signed|cancelled|entered|recalled|confirmed|checkedIn|completed|noShow|voided|opened|closed|approved|recorded|assigned)By/i.test(
            name,
          ) ||
          name === "createdBy" ||
          name === "updatedBy"
        ) {
          scalars.push({ table: tbl, column: col, uuid, model: model.name, field: name });
        }
      }
    }
  }
  const seen = new Set();
  const dedupe = (arr) =>
    arr.filter((x) => {
      const k = `${x.table}.${x.column}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  return {
    fks: dedupe(fks),
    scalars: dedupe(scalars.filter((s) => !fks.some((f) => f.table === s.table && f.column === s.column))),
  };
}

function updateStmt({ table, column, uuid }, userTable, idIsUuid) {
  const oldMatch = idIsUuid ? "m.old_id::uuid" : "m.old_id";
  const newVal = uuid || idIsUuid ? "m.new_id" : "m.new_id::text";
  return `UPDATE ${table} t SET ${column} = ${newVal} FROM _auth_user_id_map m WHERE t.${column}::text = m.old_id;`;
}

function buildIndustrySql(cfg) {
  const text = fs.readFileSync(path.join(ROOT, cfg.schema), "utf8");
  const { fks, scalars } = extractTargets(text, cfg.userModels);
  const userTable = cfg.userTable;
  const mapInsert = cfg.idIsUuid
    ? `INSERT INTO _auth_user_id_map (old_id, new_id, orch_user_id)
SELECT u.id::text, u.control_plane_user_id, u.control_plane_user_id
FROM ${userTable} u
WHERE u.control_plane_user_id IS NOT NULL
  AND u.id IS DISTINCT FROM u.control_plane_user_id
ON CONFLICT (old_id) DO NOTHING;`
    : `INSERT INTO _auth_user_id_map (old_id, new_id, orch_user_id)
SELECT u.id, u.control_plane_user_id, u.control_plane_user_id
FROM ${userTable} u
WHERE u.control_plane_user_id IS NOT NULL
  AND u.id IS DISTINCT FROM u.control_plane_user_id::text
ON CONFLICT (old_id) DO NOTHING;`;

  const guard = `-- Abort if a target orchestrator id is already taken by another row
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM _auth_user_id_map m
    JOIN ${userTable} u ON u.id::text = m.new_id::text AND u.id::text <> m.old_id
  ) THEN
    RAISE EXCEPTION 'auth_user_id_migration_conflict';
  END IF;
END $$;`;

  const nonFk = scalars.map((s) => updateStmt(s, userTable, cfg.idIsUuid));
  const fkUpdates = fks.map((s) => updateStmt(s, userTable, cfg.idIsUuid));
  const pkUpdate = cfg.idIsUuid
    ? `UPDATE ${userTable} u SET id = m.new_id FROM _auth_user_id_map m WHERE u.id::text = m.old_id;`
    : `UPDATE ${userTable} u SET id = m.new_id::text FROM _auth_user_id_map m WHERE u.id = m.old_id;`;

  const alignCp = `UPDATE ${userTable} u
SET control_plane_user_id = m.new_id
FROM _auth_user_id_map m
WHERE u.id::text = m.new_id::text AND u.control_plane_user_id IS DISTINCT FROM m.new_id;`;

  const verify = `-- Post-migration: no local PK left for mapped users
SELECT COUNT(*) AS remaining_pk_mismatch
FROM ${userTable} u
WHERE u.control_plane_user_id IS NOT NULL
  AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text;`;

  const fkAlter = fks
    .map(
      (f) => `-- ALTER TABLE ${f.table} ... ON UPDATE CASCADE — set in maintenance if FK blocks PK update (${f.table}.${f.column})`,
    )
    .join("\n");

  const columnList = [...scalars, ...fks]
    .map((c) => `${c.table}.${c.column} (${c.model}.${c.field})`)
    .sort()
    .join("\n-- ");

  return `-- ${cfg.slug}: align staff User PK to orchestrator User.id (control_plane_user_id)
-- Database: ${cfg.dbName}
-- User table: ${userTable}
-- Generated by scripts/unified-auth/generate-migrate-sql.mjs — review before prod.
-- Columns covered:
-- ${columnList || "(none besides users.id)"}

BEGIN;

CREATE TABLE IF NOT EXISTS _auth_user_id_map (
  old_id text PRIMARY KEY,
  new_id uuid NOT NULL,
  orch_user_id uuid NOT NULL,
  migrated_at timestamptz NOT NULL DEFAULT now()
);

${mapInsert}

${guard}

-- Non-FK user-id columns (explicit; Prisma schema)
${nonFk.join("\n") || "-- (none)"}

-- FK columns referencing ${userTable}(id)
${fkUpdates.join("\n") || "-- (none)"}

${fkAlter}

-- Primary key
${pkUpdate}

${alignCp}

${verify}

COMMIT;
`;
}

function buildDryrun(cfg, fks, scalars) {
  const userTable = cfg.userTable;
  const counts = [
    `SELECT 'users_pk_mismatch' AS metric, COUNT(*)::bigint AS row_count FROM ${userTable} u WHERE u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text`,
    ...[...scalars, ...fks].map(
      (c) =>
        `SELECT '${c.table}.${c.column}' AS metric, COUNT(*)::bigint AS row_count FROM ${c.table} t JOIN ${userTable} u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.${c.column}::text = u.id::text`,
    ),
  ];
  return `-- ${cfg.slug} dry-run counts (read-only). Connect: ${cfg.dbName}
${counts.join("\nUNION ALL\n")};
`;
}

function buildFinanceSql() {
  const text = fs.readFileSync(
    path.join(ROOT, "era-finance-core/packages/database/prisma/schema.prisma"),
    "utf8",
  );
  const { fks, scalars } = extractTargets(text, ["User"]);
  const nonFk = scalars.map((s) => updateStmt(s, "users", true));
  const fkUpdates = fks.map((s) => updateStmt(s, "users", true));

  const columnList = [...scalars, ...fks]
    .map((c) => `${c.table}.${c.column}`)
    .sort()
    .join("\n-- ");

  return `-- erafinance: align users.id to orchestrator User.id (email join)
-- Database: erafinance (Finance core)
-- Fill _finance_email_orch_map from orchestrator export before running.
-- After apply: all refresh tokens invalid — users must sign in again.
-- Columns covered (~${scalars.length + fks.length}):
-- ${columnList}

BEGIN;

CREATE TABLE IF NOT EXISTS _auth_user_id_map (
  old_id text PRIMARY KEY,
  new_id uuid NOT NULL,
  orch_user_id uuid NOT NULL,
  migrated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TEMP TABLE _finance_email_orch_map (
  email text PRIMARY KEY,
  orch_user_id uuid NOT NULL
);

-- PLACEHOLDER: replace with orchestrator CSV (lowercase email, orch User.id uuid)
INSERT INTO _finance_email_orch_map (email, orch_user_id) VALUES
  ('CHANGE_ME@example.com', '00000000-0000-4000-8000-000000000001'::uuid);

INSERT INTO _auth_user_id_map (old_id, new_id, orch_user_id)
SELECT u.id::text, m.orch_user_id, m.orch_user_id
FROM users u
JOIN _finance_email_orch_map m ON lower(trim(u.email)) = lower(trim(m.email))
WHERE u.id IS DISTINCT FROM m.orch_user_id
ON CONFLICT (old_id) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM _auth_user_id_map map
    JOIN users u ON u.id = map.new_id AND u.id::text <> map.old_id
  ) THEN
    RAISE EXCEPTION 'finance_auth_user_id_migration_conflict';
  END IF;
END $$;

${nonFk.join("\n")}

${fkUpdates.join("\n")}

UPDATE users u SET id = m.new_id FROM _auth_user_id_map m WHERE u.id::text = m.old_id;

SELECT COUNT(*) AS remaining_id_email_mismatch
FROM users u
JOIN _finance_email_orch_map m ON lower(trim(u.email)) = lower(trim(m.email))
WHERE u.id IS DISTINCT FROM m.orch_user_id;

COMMIT;
`;
}

const satellites = [
  {
    slug: "industry_crm",
    dbName: "industry_crm",
    schema: "era-crm/prisma/schema.prisma",
    userTable: "users",
    userModels: ["User"],
    idIsUuid: false,
    file: "migrate-industry_crm-user-ids.sql",
  },
  {
    slug: "industry_auto_service",
    dbName: "industry_auto_service",
    schema: "era-auto-service/prisma/schema.prisma",
    userTable: "users",
    userModels: ["User"],
    idIsUuid: false,
    file: "migrate-industry_auto_service-user-ids.sql",
  },
  {
    slug: "industry_retail",
    dbName: "industry_retail",
    schema: "era-retail-pos/prisma/schema.prisma",
    userTable: "users",
    userModels: ["User"],
    idIsUuid: false,
    file: "migrate-industry_retail-user-ids.sql",
  },
  {
    slug: "industry_wholesale",
    dbName: "industry_wholesale",
    schema: "era-wholesale/prisma/schema.prisma",
    userTable: "users",
    userModels: ["User"],
    idIsUuid: false,
    file: "migrate-industry_wholesale-user-ids.sql",
  },
  {
    slug: "industry_logistics",
    dbName: "industry_logistics",
    schema: "era-logistics/prisma/schema.prisma",
    userTable: "users",
    userModels: ["User"],
    idIsUuid: false,
    file: "migrate-industry_logistics-user-ids.sql",
  },
  {
    slug: "industry_construction",
    dbName: "industry_construction",
    schema: "era-construction/prisma/schema.prisma",
    userTable: "users",
    userModels: ["User"],
    idIsUuid: false,
    file: "migrate-industry_construction-user-ids.sql",
  },
  {
    slug: "industry_fnb_pos",
    dbName: "industry_fnb_pos",
    schema: "era-fnb-pos/prisma/schema.prisma",
    userTable: "users",
    userModels: ["User"],
    idIsUuid: false,
    file: "migrate-industry_fnb_pos-user-ids.sql",
  },
  {
    slug: "industry_clinic",
    dbName: "industry_clinic",
    schema: "era-clinic/prisma/schema.prisma",
    userTable: "users",
    userModels: ["User"],
    idIsUuid: false,
    file: "migrate-industry_clinic-user-ids.sql",
  },
  {
    slug: "industry_hotel",
    dbName: "industry_hotel",
    schema: "era-hotel-pms/prisma/schema.prisma",
    userTable: '"User"',
    userModels: ["User"],
    idIsUuid: true,
    file: "migrate-industry_hotel-user-ids.sql",
  },
  {
    slug: "industry_banking",
    dbName: "industry_banking",
    schema: "era-bank/prisma/schema.prisma",
    userTable: "ops_users",
    userModels: ["OpsUser"],
    idIsUuid: false,
    file: "migrate-industry_banking-ops-user-ids.sql",
  },
];

for (const cfg of satellites) {
  const sql = buildIndustrySql(cfg);
  const text = fs.readFileSync(path.join(ROOT, cfg.schema), "utf8");
  const targets = extractTargets(text, cfg.userModels);
  const dry = buildDryrun(cfg, targets.fks, targets.scalars);
  fs.writeFileSync(path.join(OUT, cfg.file), sql);
  fs.writeFileSync(
    path.join(OUT, cfg.file.replace(".sql", "-dryrun.sql")),
    dry,
  );
  console.log("wrote", cfg.file, targets.fks.length + targets.scalars.length, "columns");
}

fs.writeFileSync(path.join(OUT, "migrate-finance-user-ids.sql"), buildFinanceSql());
const finText = fs.readFileSync(
  path.join(ROOT, "era-finance-core/packages/database/prisma/schema.prisma"),
  "utf8",
);
const finTargets = extractTargets(finText, ["User"]);
fs.writeFileSync(
  path.join(OUT, "migrate-finance-user-ids-dryrun.sql"),
  buildDryrun(
    { slug: "erafinance", dbName: "erafinance", userTable: "users" },
    finTargets.fks,
    finTargets.scalars,
  ),
);
console.log("wrote migrate-finance-user-ids.sql", finTargets.fks.length + finTargets.scalars.length);