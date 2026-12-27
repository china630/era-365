import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildProfileFromSatelliteKey,
  parseStaffUserModelFromSchema,
  STAFF_MIGRATE_SCHEMA_BY_SATELLITE,
} from "../lib/staff-migrate-satellite-sql.ts";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

describe("staff-migrate Prisma-derived SQL", () => {
  for (const key of [
    "industry_logistics",
    "industry_construction",
    "industry_crm",
    "industry_auto_service",
    "industry_wholesale",
  ]) {
    it(`${key} uses organization_id and passwordHash from real schema`, () => {
      const schemaPath = resolve(repoRoot, STAFF_MIGRATE_SCHEMA_BY_SATELLITE[key]);
      const cols = parseStaffUserModelFromSchema(readFileSync(schemaPath, "utf8"));
      assert.equal(cols.passwordHash, "passwordHash");
      assert.equal(cols.organizationId, "organization_id");
      const p = buildProfileFromSatelliteKey(key);
      assert.match(p.loadActiveStaffSql, /organization_id/);
      assert.match(p.loadActiveStaffSql, /"passwordHash"/);
      assert.doesNotMatch(p.loadActiveStaffSql, /password_hash AS/);
    });
  }

  it("industry_fnb_pos uses users table, password_hash and roles join", () => {
    const p = buildProfileFromSatelliteKey("industry_fnb_pos");
    assert.match(p.loadActiveStaffSql, /FROM users u/);
    assert.match(p.loadActiveStaffSql, /password_hash/);
    assert.match(p.loadActiveStaffSql, /JOIN roles sat_role/);
    assert.doesNotMatch(p.loadActiveStaffSql, /JOIN "Role" sat_role/);
  });

  it("logistics schema has no cpEmploymentId column mapping", () => {
    const schemaPath = resolve(
      repoRoot,
      STAFF_MIGRATE_SCHEMA_BY_SATELLITE.industry_logistics,
    );
    const cols = parseStaffUserModelFromSchema(readFileSync(schemaPath, "utf8"));
    assert.equal(cols.cpEmploymentId, null);
  });

  it("construction schema maps cp_employment_id", () => {
    const schemaPath = resolve(
      repoRoot,
      STAFF_MIGRATE_SCHEMA_BY_SATELLITE.industry_construction,
    );
    const cols = parseStaffUserModelFromSchema(readFileSync(schemaPath, "utf8"));
    assert.equal(cols.cpEmploymentId, "cp_employment_id");
  });

  it("industry_clinic uses camelCase organizationId column", () => {
    const p = buildProfileFromSatelliteKey("industry_clinic");
    assert.match(p.loadActiveStaffSql, /"organizationId"/);
    assert.doesNotMatch(p.loadActiveStaffSql, /organization_id::text AS "organizationId"/);
  });

  it("includes sso:no-password active staff for alias-only cutover", () => {
    const p = buildProfileFromSatelliteKey("industry_clinic");
    assert.doesNotMatch(p.loadActiveStaffSql, /sso:no-password/);
  });
});