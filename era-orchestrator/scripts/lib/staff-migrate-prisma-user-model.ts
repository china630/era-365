import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

function resolveLibDir(): string {
  const entry = process.argv[1];
  if (entry) {
    const base = dirname(entry);
    if (/[/\\]dist[/\\]?$/.test(base)) {
      return resolve(base, "../lib");
    }
    if (/[/\\]__tests__[/\\]?$/.test(base)) {
      return resolve(base, "../lib");
    }
    if (/[/\\]scripts[/\\]?$/.test(base)) {
      return resolve(base, "lib");
    }
  }
  return resolve(process.cwd(), "scripts/lib");
}

const LIB_DIR = resolveLibDir();

function resolveBakedSchemasPath(): string {
  const fromEnv = process.env.STAFF_MIGRATE_BAKED_SCHEMAS?.trim();
  if (fromEnv) return fromEnv;
  const entry = process.argv[1];
  if (entry) {
    return resolve(dirname(entry), "../staff-migrate-baked/schemas.json");
  }
  return resolve(LIB_DIR, "../staff-migrate-baked/schemas.json");
}

export type StaffMigrateRoleColumns = {
  tableSql: string;
  id: string;
  code: string;
};

export type StaffMigrateUserColumns = {
  tableName: string;
  tableSql: string;
  id: string;
  organizationId: string;
  login: string;
  email: string;
  phone: string;
  passwordHash: string;
  status: string;
  controlPlaneUserId: string;
  cpEmploymentId: string | null;
  roleId: string | null;
  loginAlias: "login" | "username";
};

const REPO_ROOT = resolve(LIB_DIR, "../../..");

function loadBakedSchemaText(satelliteKey: string): string | null {
  const bakedPath = resolveBakedSchemasPath();
  if (!existsSync(bakedPath)) return null;
  const manifest = JSON.parse(
    readFileSync(bakedPath, "utf8"),
  ) as Record<string, string>;
  const text = manifest[satelliteKey.trim()];
  return text?.trim() ? text : null;
}

/** Satellite key → Prisma schema path (from repo root). */
export const STAFF_MIGRATE_SCHEMA_BY_SATELLITE: Record<string, string> = {
  industry_hotel_pms: "era-hotel-pms/prisma/schema.prisma",
  industry_clinic: "era-clinic/prisma/schema.prisma",
  industry_fnb_pos: "era-fnb-pos/prisma/schema.prisma",
  industry_retail: "era-retail-pos/prisma/schema.prisma",
  industry_logistics: "era-logistics/prisma/schema.prisma",
  industry_construction: "era-construction/prisma/schema.prisma",
  industry_crm: "era-crm/prisma/schema.prisma",
  industry_auto_service: "era-auto-service/prisma/schema.prisma",
  industry_wholesale: "era-wholesale/prisma/schema.prisma",
};

function sqlIdent(name: string): string {
  if (/^[a-z][a-z0-9_]*$/.test(name)) return name;
  return `"${name}"`;
}

function columnName(field: string, map?: string): string {
  if (map?.trim()) return map.trim();
  return field;
}

/** Parse `model Role` when present (table name from @@map). */
export function parseStaffRoleModelFromSchema(
  schemaText: string,
): StaffMigrateRoleColumns | null {
  const modelMatch = schemaText.match(/model\s+Role\s*\{([\s\S]*?)^\}/m);
  if (!modelMatch) return null;
  const body = modelMatch[1];
  const tableMap = body.match(/@@map\("([^"]+)"\)/)?.[1];
  const tableName = tableMap ?? "Role";
  const fields: Record<string, string> = {};
  for (const line of body.split("\n")) {
    const m = line.match(/^\s*(\w+)\s+/);
    if (!m) continue;
    const field = m[1];
    const map = line.match(/@map\("([^"]+)"\)/)?.[1];
    if (field === "id" || field === "code") {
      fields[field] = columnName(field, map);
    }
  }
  return {
    tableSql: sqlIdent(tableName),
    id: fields.id ?? "id",
    code: fields.code ?? "code",
  };
}

/** Parse `model User` / `model OpsUser` staff table shape from a Prisma schema file. */
export function parseStaffUserModelFromSchema(schemaText: string): StaffMigrateUserColumns {
  const modelMatch = schemaText.match(
    /model\s+(User|OpsUser)\s*\{([\s\S]*?)^\}/m,
  );
  if (!modelMatch) {
    throw new Error("No User/OpsUser model in schema");
  }
  const modelName = modelMatch[1];
  const body = modelMatch[2];
  const tableMap = body.match(/@@map\("([^"]+)"\)/)?.[1];
  const tableName = tableMap ?? modelName;
  const tableSql = sqlIdent(tableName);

  const fields: Record<string, string> = {};
  let cpEmploymentId: string | null = null;
  let roleId: string | null = null;
  let loginAlias: "login" | "username" = "login";

  for (const line of body.split("\n")) {
    const m = line.match(/^\s*(\w+)\s+/);
    if (!m) continue;
    const field = m[1];
    const map = line.match(/@map\("([^"]+)"\)/)?.[1];
    if (
      [
        "id",
        "organizationId",
        "login",
        "username",
        "email",
        "phone",
        "passwordHash",
        "status",
        "controlPlaneUserId",
        "cpEmploymentId",
        "roleId",
      ].includes(field)
    ) {
      fields[field] = columnName(field, map);
    }
    if (field === "cpEmploymentId") {
      cpEmploymentId = columnName(field, map);
    }
    if (field === "roleId") {
      roleId = columnName(field, map);
    }
    if (field === "username") loginAlias = "username";
  }

  const passwordHash = fields.passwordHash ?? "passwordHash";
  const organizationId = fields.organizationId ?? "organizationId";
  const loginCol =
    loginAlias === "username" ? fields.username ?? "username" : fields.login ?? "login";

  return {
    tableName,
    tableSql,
    id: fields.id ?? "id",
    organizationId,
    login: loginCol,
    email: fields.email ?? "email",
    phone: fields.phone ?? "phone",
    passwordHash,
    status: fields.status ?? "status",
    controlPlaneUserId:
      fields.controlPlaneUserId ?? "control_plane_user_id",
    cpEmploymentId,
    roleId,
    loginAlias,
  };
}

export function loadStaffMigrateUserColumns(satelliteKey: string): StaffMigrateUserColumns {
  const key = satelliteKey.trim();
  const baked = loadBakedSchemaText(key);
  if (baked) {
    return parseStaffUserModelFromSchema(baked);
  }
  const rel = STAFF_MIGRATE_SCHEMA_BY_SATELLITE[key];
  if (!rel) {
    throw new Error(`No Prisma schema mapped for satellite key ${satelliteKey}`);
  }
  const abs = resolve(REPO_ROOT, rel);
  const text = readFileSync(abs, "utf8");
  return parseStaffUserModelFromSchema(text);
}

export function loadStaffMigrateSchemaText(satelliteKey: string): string {
  const key = satelliteKey.trim();
  const baked = loadBakedSchemaText(key);
  if (baked) return baked;
  const rel = STAFF_MIGRATE_SCHEMA_BY_SATELLITE[key];
  if (!rel) {
    throw new Error(`No Prisma schema mapped for satellite key ${satelliteKey}`);
  }
  return readFileSync(resolve(REPO_ROOT, rel), "utf8");
}

export function buildStaffMigrateSqlFromColumns(
  cols: StaffMigrateUserColumns,
  satelliteKey: string,
  schemaText?: string,
): {
  loadActiveStaffSql: string;
  writeBackControlPlaneUserIdSql: string;
} {
  const u = "u";
  const roleCols =
    cols.roleId != null && schemaText
      ? parseStaffRoleModelFromSchema(schemaText)
      : null;
  const roleJoin =
    cols.roleId != null && roleCols
      ? `LEFT JOIN ${roleCols.tableSql} sat_role ON sat_role.${sqlIdent(roleCols.id)} = ${u}.${sqlIdent(cols.roleId)}`
      : cols.roleId != null
        ? `LEFT JOIN ${sqlIdent("Role")} sat_role ON sat_role.${sqlIdent("id")} = ${u}.${sqlIdent(cols.roleId)}`
        : "";
  const roleCodeCol =
    roleCols?.code ?? "code";
  const roleSelect =
    cols.roleId != null
      ? `, sat_role.${sqlIdent(roleCodeCol)} AS "satelliteRoleCode"`
      : `, NULL::text AS "satelliteRoleCode"`;

  const cpSelect = cols.cpEmploymentId
    ? `${u}.${sqlIdent(cols.cpEmploymentId)}::text AS "cpEmploymentId"`
    : `NULL::text AS "cpEmploymentId"`;

  const pwd = sqlIdent(cols.passwordHash);
  const loadActiveStaffSql = `
  SELECT
    ${u}.${sqlIdent(cols.id)}::text AS id,
    ${u}.${sqlIdent(cols.organizationId)}::text AS "organizationId",
    ${u}.${sqlIdent(cols.login)} AS login,
    ${u}.${sqlIdent(cols.email)} AS email,
    ${u}.${sqlIdent(cols.phone)} AS phone,
    ${u}.${pwd} AS "passwordHash",
    ${u}.${sqlIdent(cols.status)}::text AS status,
    ${u}.${sqlIdent(cols.controlPlaneUserId)}::text AS "controlPlaneUserId",
    ${cpSelect}
    ${roleSelect}
  FROM ${cols.tableSql} ${u}
  ${roleJoin}
  WHERE ${u}.${sqlIdent(cols.status)} = 'ACTIVE'
    AND ${u}.${pwd} IS NOT NULL
`;

  const writeBackControlPlaneUserIdSql = `
  UPDATE ${cols.tableSql}
  SET ${sqlIdent(cols.controlPlaneUserId)} = $1::uuid
  WHERE ${sqlIdent(cols.id)} = $2
`;

  void satelliteKey;
  return { loadActiveStaffSql, writeBackControlPlaneUserIdSql };
}