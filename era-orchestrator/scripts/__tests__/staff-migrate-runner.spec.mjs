import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { detectCrossSatelliteStaffAliasConflicts } from "../lib/staff-migrate-cross-satellite-preflight.ts";

describe("detectCrossSatelliteStaffAliasConflicts", () => {
  it("blocks two different orch users claiming the same login in one org", () => {
    const conflicts = detectCrossSatelliteStaffAliasConflicts([
      {
        organizationId: "o1",
        kind: "LOGIN",
        normalizedValue: "dup",
        satelliteKey: "industry_hotel_pms",
        satelliteUserId: "h1",
        orchestratorUserId: "orch-a",
      },
      {
        organizationId: "o1",
        kind: "LOGIN",
        normalizedValue: "dup",
        satelliteKey: "industry_clinic",
        satelliteUserId: "c1",
        orchestratorUserId: "orch-b",
      },
    ]);
    assert.equal(conflicts.length, 1);
  });

  it("allows the same orchestrator user across satellites", () => {
    const conflicts = detectCrossSatelliteStaffAliasConflicts([
      {
        organizationId: "o1",
        kind: "LOGIN",
        normalizedValue: "shared",
        satelliteKey: "industry_hotel_pms",
        satelliteUserId: "h1",
        orchestratorUserId: "orch-same",
      },
      {
        organizationId: "o1",
        kind: "LOGIN",
        normalizedValue: "shared",
        satelliteKey: "industry_fnb_pos",
        satelliteUserId: "f1",
        orchestratorUserId: "orch-same",
      },
    ]);
    assert.equal(conflicts.length, 0);
  });

  it("blocks two pending new users with the same login", () => {
    const conflicts = detectCrossSatelliteStaffAliasConflicts([
      {
        organizationId: "o1",
        kind: "PHONE",
        normalizedValue: "+994501234567",
        satelliteKey: "a",
        satelliteUserId: "1",
        orchestratorUserId: null,
      },
      {
        organizationId: "o1",
        kind: "PHONE",
        normalizedValue: "+994501234567",
        satelliteKey: "b",
        satelliteUserId: "2",
        orchestratorUserId: null,
      },
    ]);
    assert.equal(conflicts.length, 1);
  });
});