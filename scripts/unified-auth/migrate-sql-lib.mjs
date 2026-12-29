/**
 * Prisma-accurate industry user PK migration SQL builders.
 * Import from generate-migrate-sql.mjs and CI tests.
 */
import fs from "node:fs";
import path from "node:path";

const JSON_USER_ID_KEYS = [
  "actorUserId",
  "userId",
  "createdByUserId",
  "authorUserId",
  "ownerId",
  "assigneeId",
  "inviterUserId",
  "inviteeUserId",
];

const SCALAR_FIELD_DENY = /tokenHash$/i;

export function parseSchema(text) {
  const models = new Map();
  let current = null;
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

export function tableSqlIdent(model) {
  if (model.map) {
    return /^[a-z_][a-z0-9_]*$/.test(model.map) ? model.map : `"${model.map}"`;
  }
  return `"${model.name}"`;
}

export function fieldDbColumn(line) {
  const name = line.match(/^\s+(\w+)\s+/)?.[1];
  if (!name) return null;
  const mm = line.match(/@map\("([^"]+)"\)/);
  return mm ? mm[1] : name;
}

export function quoteCol(col) {
  if (/^[a-z_][a-z0-9_]*$/.test(col)) return col;
  return `"${col.replace(/"/g, '""')}"`;
}

function fieldLine(models, modelName, fieldName) {
  const model = models.get(modelName);
  return model?.lines.find((l) => l.match(new RegExp(`^\\s+${fieldName}\\s+`)));
}

function isUserRefLine(line, userModels) {
  return userModels.some((um) => line.includes(` ${um} `) || line.includes(` ${um}?`));
}

function relationOnUpdateCascade(relationLine) {
  if (/onUpdate:\s*(NoAction|Restrict)/i.test(relationLine)) return false;
  return true;
}

function isScalarUserIdField(name) {
  if (SCALAR_FIELD_DENY.test(name)) return false;
  if (/userId$/i.test(name) || /UserId$/i.test(name)) return true;
  if (name === "ownerId" || name === "assigneeId" || name === "authorId") return true;
  if (/ByUserId$/i.test(name)) return true;
  if (
    /^(created|updated|deleted|invited|decided|actor|author|owner|assignee|uploaded|rated|requested|approver|inviter|invitee|mentioned|published|signed|cancelled|entered|recalled|confirmed|checkedIn|completed|noShow|voided|opened|closed|approved|recorded|assigned)By/i.test(
      name,
    )
  ) {
    return true;
  }
  return name === "createdBy" || name === "updatedBy";
}

/** @returns {{ fks: object[], scalars: object[], jsonFields: object[], userTable: string, idIsUuid: boolean, cpCol: string }} */
export function analyzeSchema(text, userModels) {
  const models = parseSchema(text);
  const userModelName = userModels[0];
  const userModel = models.get(userModelName);
  if (!userModel) throw new Error(`missing model ${userModelName}`);
  const userTable = tableSqlIdent(userModel);
  const idLine = fieldLine(models, userModelName, "id");
  const idIsUuid = idLine?.includes("@db.Uuid") || idLine?.includes("@default(uuid())");
  const cpLine = fieldLine(models, userModelName, "controlPlaneUserId");
  const cpCol = cpLine ? fieldDbColumn(cpLine) : "control_plane_user_id";

  const fks = [];
  const scalars = [];
  const jsonFields = [];

  for (const model of models.values()) {
    if (userModels.includes(model.name)) continue;
    const tbl = tableSqlIdent(model);
    for (const line of model.lines) {
      const jsonM = line.match(/^\s+(\w+)\s+Json\b/);
      if (jsonM) {
        const col = fieldDbColumn(line);
        if (col) jsonFields.push({ table: tbl, column: col, field: jsonM[1], model: model.name });
      }
      if (line.includes("@relation(fields:") && isUserRefLine(line, userModels)) {
        const fm = line.match(/@relation\(fields:\s*\[(\w+)\]/);
        if (!fm) continue;
        const field = fm[1];
        const fl = fieldLine(models, model.name, field);
        if (!fl) continue;
        const col = fieldDbColumn(fl);
        const uuid = fl.includes("@db.Uuid");
        const onUpdateCascade = relationOnUpdateCascade(line);
        fks.push({
          table: tbl,
          column: col,
          uuid,
          model: model.name,
          field,
          onUpdateCascade,
        });
      } else if (line.match(/^\s+\w+\s+(String|Json)/) && !line.includes("@relation")) {
        const fm = line.match(/^\s+(\w+)\s+(String|Json)/);
        const name = fm[1];
        if (fm[2] === "Json") continue;
        if (!isScalarUserIdField(name)) continue;
        const col = fieldDbColumn(line);
        const uuid = line.includes("@db.Uuid");
        scalars.push({ table: tbl, column: col, uuid, model: model.name, field: name });
      }
    }
  }

  const dedupe = (arr, keyFn) => {
    const seen = new Set();
    return arr.filter((x) => {
      const k = keyFn(x);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  };

  const fkKeys = new Set(fks.map((f) => `${f.table}\0${f.column}`));
  const scalarsOnly = dedupe(
    scalars.filter((s) => !fkKeys.has(`${s.table}\0${s.column}`)),
    (x) => `${x.table}\0${x.column}`,
  );
  const fksDeduped = dedupe(fks, (x) => `${x.table}\0${x.column}`);

  return {
    fks: fksDeduped,
    scalars: scalarsOnly,
    jsonFields: dedupe(jsonFields, (x) => `${x.table}\0${x.column}`),
    userTable,
    idIsUuid,
    cpCol: quoteCol(cpCol),
  };
}

function updateColStmt(target, idIsUuid) {
  const { table, column, uuid } = target;
  const col = quoteCol(column);
  const newVal = uuid || idIsUuid ? "m.new_id" : "m.new_id::text";
  return `UPDATE ${table} t SET ${col} = ${newVal} FROM _auth_user_id_map m WHERE t.${col}::text = m.old_id;`;
}

function buildJsonUpdates(jsonFields, idIsUuid) {
  const stmts = [];
  for (const jf of jsonFields) {
    const col = quoteCol(jf.column);
    for (const key of JSON_USER_ID_KEYS) {
      stmts.push(
        `UPDATE ${jf.table} t SET ${col} = jsonb_set(t.${col}::jsonb, '{${key}}', to_jsonb(m.new_id::text), true)
FROM _auth_user_id_map m
WHERE jsonb_typeof(t.${col}::jsonb) = 'object' AND t.${col}::jsonb->>'${key}' = m.old_id;`,
      );
    }
  }
  return stmts;
}

export function buildIndustrySql(cfg, schemaText) {
  const { fks, scalars, jsonFields, userTable, idIsUuid, cpCol } = analyzeSchema(
    schemaText,
    cfg.userModels,
  );

  const manualBeforePk = [
    ...scalars,
    ...fks.filter((f) => !f.onUpdateCascade),
  ];

  const cascadeFkList = fks
    .filter((f) => f.onUpdateCascade)
    .map((f) => `${f.table}.${quoteCol(f.column)} (${f.model}.${f.field}, ON UPDATE CASCADE)`)
    .sort();

  const mapInsert = idIsUuid
    ? `INSERT INTO _auth_user_id_map (old_id, new_id, orch_user_id)
SELECT u.id::text, u.${cpCol}, u.${cpCol}
FROM ${userTable} u
WHERE u.${cpCol} IS NOT NULL
  AND u.id::text IS DISTINCT FROM u.${cpCol}::text;`
    : `INSERT INTO _auth_user_id_map (old_id, new_id, orch_user_id)
SELECT u.id::text, u.${cpCol}, u.${cpCol}
FROM ${userTable} u
WHERE u.${cpCol} IS NOT NULL
  AND u.id::text IS DISTINCT FROM u.${cpCol}::text;`;

  const guardConflict = `DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM _auth_user_id_map m
    JOIN ${userTable} u ON u.id::text = m.new_id::text AND u.id::text <> m.old_id
  ) THEN
    RAISE EXCEPTION 'auth_user_id_migration_conflict: target id already owned by another row';
  END IF;
  IF EXISTS (SELECT 1 FROM _auth_user_id_map GROUP BY new_id HAVING COUNT(*) > 1) THEN
    RAISE EXCEPTION 'auth_user_id_migration_collision: two legacy users map to the same orchestrator id';
  END IF;
END $$;`;

  const manualSql = manualBeforePk.map((s) => updateColStmt(s, idIsUuid));
  const jsonSql = buildJsonUpdates(jsonFields, idIsUuid);

  const pkCol = quoteCol("id");
  const pkUpdate = idIsUuid
    ? `UPDATE ${userTable} u SET ${pkCol} = m.new_id FROM _auth_user_id_map m WHERE u.id::text = m.old_id;`
    : `UPDATE ${userTable} u SET ${pkCol} = m.new_id::text FROM _auth_user_id_map m WHERE u.id::text = m.old_id;`;

  const alignCp = `UPDATE ${userTable} u SET ${cpCol} = m.new_id FROM _auth_user_id_map m WHERE u.id::text = m.new_id::text AND u.${cpCol} IS DISTINCT FROM m.new_id;`;

  const verify = `SELECT COUNT(*) AS remaining_pk_mismatch
FROM ${userTable} u
WHERE u.${cpCol} IS NOT NULL
  AND u.id::text IS DISTINCT FROM u.${cpCol}::text;`;

  const columnList = [...manualBeforePk]
    .map((c) => `${c.table}.${quoteCol(c.column)} (${c.model}.${c.field})`)
    .sort()
    .join("\n-- ");

  return `-- ${cfg.slug}: align staff User PK to orchestrator User.id (${cpCol.replace(/"/g, "")})
-- Database: ${cfg.dbName}
-- User table: ${userTable}
-- Generated by scripts/unified-auth/generate-migrate-sql.mjs — review before prod.
-- Satellite audit integrity_hash does not include user_id — no reseal (unlike Finance audit_logs).
-- Idempotency: temp map; empty map when already aligned.
-- FK ON UPDATE CASCADE children (not listed) follow PK update:
-- ${cascadeFkList.join("\n-- ") || "(none)"}
-- Manual before PK:
-- ${columnList || "(none besides PK)"}

BEGIN;

CREATE TEMP TABLE _auth_user_id_map (
  old_id text PRIMARY KEY,
  new_id uuid NOT NULL,
  orch_user_id uuid NOT NULL
) ON COMMIT DROP;

${mapInsert}

${guardConflict}

-- Non-cascade user-id columns (incl. satellite_audit_logs without FK)
${manualSql.join("\n") || "-- (none)"}

${jsonSql.length ? `-- JSON / jsonb user-id fields\n${jsonSql.join("\n\n")}` : "-- (no json user-id rewrites)"}

-- Primary key (ON UPDATE CASCADE FKs follow)
${pkUpdate}

${alignCp}

${verify}

COMMIT;
`;
}

export function buildDryrun(cfg, schemaText) {
  const { fks, scalars, jsonFields, userTable, cpCol } = analyzeSchema(schemaText, cfg.userModels);
  const all = [...scalars, ...fks.filter((f) => !f.onUpdateCascade)];
  const lines = [
    `SELECT 'pk_mismatch' AS metric, COUNT(*)::bigint AS row_count FROM ${userTable} u WHERE u.${cpCol} IS NOT NULL AND u.id::text IS DISTINCT FROM u.${cpCol}::text`,
    ...all.map(
      (c) =>
        `SELECT '${c.table}.${quoteCol(c.column)}' AS metric, COUNT(*)::bigint AS row_count FROM ${c.table} t JOIN ${userTable} u ON u.${cpCol} IS NOT NULL AND u.id::text IS DISTINCT FROM u.${cpCol}::text AND t.${quoteCol(c.column)}::text = u.id::text`,
    ),
    ...jsonFields.flatMap((jf) =>
      JSON_USER_ID_KEYS.map(
        (key) =>
          `SELECT '${jf.table}.${quoteCol(jf.column)}.${key}' AS metric, COUNT(*)::bigint AS row_count FROM ${jf.table} t JOIN ${userTable} u ON u.${cpCol} IS NOT NULL AND u.id::text IS DISTINCT FROM u.${cpCol}::text AND t.${quoteCol(jf.column)}::jsonb->>'${key}' = u.id::text`,
      ),
    ),
  ];
  return `-- ${cfg.slug} dry-run counts (read-only). Connect: ${cfg.dbName}
${lines.join("\nUNION ALL\n")};
`;
}

export function writeAllMigrations(root, outDir, satellites) {
  for (const cfg of satellites) {
    const schemaText = fs.readFileSync(path.join(root, cfg.schema), "utf8");
    const sql = buildIndustrySql(cfg, schemaText);
    const dry = buildDryrun(cfg, schemaText);
    fs.writeFileSync(path.join(outDir, cfg.file), sql);
    fs.writeFileSync(path.join(outDir, cfg.file.replace(".sql", "-dryrun.sql")), dry);
    const summary = analyzeSchema(schemaText, cfg.userModels);
    console.log(
      "wrote",
      cfg.file,
      summary.scalars.length + summary.fks.length,
      "refs",
      "table",
      summary.userTable,
    );
  }
}