/** Satellite DB shapes for staff credential backfill (read + write-back SQL). */

import {
  buildStaffMigrateSqlFromColumns,
  loadStaffMigrateUserColumns,
  parseStaffUserModelFromSchema,
  STAFF_MIGRATE_SCHEMA_BY_SATELLITE,
  type StaffMigrateUserColumns,
} from "./staff-migrate-prisma-user-model.ts";

export type SatelliteStaffRow = {
  id: string;
  organizationId: string;
  login: string;
  email: string | null;
  phone: string | null;
  passwordHash: string;
  status: string;
  controlPlaneUserId: string | null;
  cpEmploymentId: string | null;
  satelliteRoleCode?: string | null;
};

export type SatelliteSqlProfile = {
  key: string;
  loadActiveStaffSql: string;
  writeBackControlPlaneUserIdSql: string;
  writeBackPasswordHashSql: string;
};

const BANK_OPS_USER_SELECT = `
  SELECT
    id::text,
    organization_id::text AS "organizationId",
    username AS login,
    NULL::text AS email,
    NULL::text AS phone,
    "passwordHash",
    status::text AS status,
    control_plane_user_id::text AS "controlPlaneUserId",
    NULL::text AS "cpEmploymentId",
    NULL::text AS "satelliteRoleCode"
  FROM "OpsUser"
  WHERE status = 'ACTIVE'
    AND "passwordHash" IS NOT NULL
`;

const WRITE_BACK_BANK = `
  UPDATE "OpsUser"
  SET control_plane_user_id = $1::uuid
  WHERE id = $2
`;

const WRITE_BACK_BANK_PASSWORD = `
  UPDATE "OpsUser"
  SET "passwordHash" = $1
  WHERE id = $2
`;

export {
  parseStaffUserModelFromSchema,
  loadStaffMigrateUserColumns,
  STAFF_MIGRATE_SCHEMA_BY_SATELLITE,
  type StaffMigrateUserColumns,
};

export function buildProfileFromSatelliteKey(satelliteKey: string): SatelliteSqlProfile {
  const key = satelliteKey.trim();
  if (key === "industry_banking") {
    return {
      key,
      loadActiveStaffSql: BANK_OPS_USER_SELECT,
      writeBackControlPlaneUserIdSql: WRITE_BACK_BANK,
      writeBackPasswordHashSql: WRITE_BACK_BANK_PASSWORD,
    };
  }
  const cols = loadStaffMigrateUserColumns(key);
  const sql = buildStaffMigrateSqlFromColumns(cols, key);
  return { key, ...sql };
}

export function resolveStaffMigrateSqlProfile(satelliteKey: string): SatelliteSqlProfile {
  return buildProfileFromSatelliteKey(satelliteKey);
}