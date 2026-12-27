/** Satellite DB shapes for staff credential backfill (read + write-back SQL). */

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
};

export type SatelliteSqlProfile = {
  key: string;
  loadActiveStaffSql: string;
  writeBackControlPlaneUserIdSql: string;
};

const ACTIVE_PASSWORD_FILTER = `AND "passwordHash" IS NOT NULL AND "passwordHash" <> 'sso:no-password'`;

const ACTIVE_PASSWORD_FILTER_SNAKE = `AND password_hash IS NOT NULL AND password_hash <> 'sso:no-password'`;

/** Prisma default camelCase `"User"` table (clinic, hotel, retail, …). */
const PRISMA_USER_SELECT = `
  SELECT
    id::text,
    "organizationId",
    login,
    email,
    phone,
    "passwordHash",
    status::text AS status,
    control_plane_user_id::text AS "controlPlaneUserId",
    cp_employment_id::text AS "cpEmploymentId"
  FROM "User"
  WHERE status = 'ACTIVE'
  ${ACTIVE_PASSWORD_FILTER}
`;

/** Snake_case User table (logistics, construction, CRM, auto-service, wholesale). */
const SNAKE_USER_SELECT = `
  SELECT
    id::text,
    organization_id::text AS "organizationId",
    login,
    email,
    phone,
    password_hash AS "passwordHash",
    status::text AS status,
    control_plane_user_id::text AS "controlPlaneUserId",
    cp_employment_id::text AS "cpEmploymentId"
  FROM "User"
  WHERE status = 'ACTIVE'
  ${ACTIVE_PASSWORD_FILTER_SNAKE}
`;

const FNB_USERS_SELECT = `
  SELECT
    id::text,
    organization_id::text AS "organizationId",
    login,
    email,
    phone,
    password_hash AS "passwordHash",
    status::text AS status,
    control_plane_user_id::text AS "controlPlaneUserId",
    cp_employment_id::text AS "cpEmploymentId"
  FROM users
  WHERE status = 'ACTIVE'
    AND password_hash IS NOT NULL
    AND password_hash <> 'sso:no-password'
`;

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
    NULL::text AS "cpEmploymentId"
  FROM "OpsUser"
  WHERE status = 'ACTIVE'
    AND "passwordHash" IS NOT NULL
`;

const WRITE_BACK_USER = `
  UPDATE "User"
  SET control_plane_user_id = $1::uuid
  WHERE id = $2
`;

const WRITE_BACK_FNB = `
  UPDATE users
  SET control_plane_user_id = $1::uuid
  WHERE id = $2
`;

const WRITE_BACK_BANK = `
  UPDATE "OpsUser"
  SET control_plane_user_id = $1::uuid
  WHERE id = $2
`;

const SNAKE_ORG_SATELLITES = new Set([
  "industry_logistics",
  "industry_construction",
  "industry_crm",
  "industry_auto_service",
  "industry_wholesale",
]);

const PROFILES: Record<string, SatelliteSqlProfile> = {
  industry_fnb_pos: {
    key: "industry_fnb_pos",
    loadActiveStaffSql: FNB_USERS_SELECT,
    writeBackControlPlaneUserIdSql: WRITE_BACK_FNB,
  },
  industry_banking: {
    key: "industry_banking",
    loadActiveStaffSql: BANK_OPS_USER_SELECT,
    writeBackControlPlaneUserIdSql: WRITE_BACK_BANK,
  },
};

export function resolveStaffMigrateSqlProfile(satelliteKey: string): SatelliteSqlProfile {
  const key = satelliteKey.trim();
  const known = PROFILES[key];
  if (known) return known;
  const loadActiveStaffSql = SNAKE_ORG_SATELLITES.has(key)
    ? SNAKE_USER_SELECT
    : PRISMA_USER_SELECT;
  return {
    key,
    loadActiveStaffSql,
    writeBackControlPlaneUserIdSql: WRITE_BACK_USER,
  };
}