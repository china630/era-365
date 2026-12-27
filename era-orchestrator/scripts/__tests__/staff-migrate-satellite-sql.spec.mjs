import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolveStaffMigrateSqlProfile } from "../lib/staff-migrate-satellite-sql.ts";

describe("staff-migrate-satellite-sql profiles", () => {
  for (const key of [
    "industry_logistics",
    "industry_construction",
    "industry_crm",
    "industry_auto_service",
    "industry_wholesale",
  ]) {
    it(`${key} uses snake_case organization_id`, () => {
      const p = resolveStaffMigrateSqlProfile(key);
      assert.match(p.loadActiveStaffSql, /organization_id::text AS "organizationId"/);
      assert.match(p.loadActiveStaffSql, /password_hash AS "passwordHash"/);
    });
  }

  it("industry_clinic uses camelCase organizationId column", () => {
    const p = resolveStaffMigrateSqlProfile("industry_clinic");
    assert.match(p.loadActiveStaffSql, /"organizationId"/);
    assert.doesNotMatch(p.loadActiveStaffSql, /organization_id::text/);
  });
});