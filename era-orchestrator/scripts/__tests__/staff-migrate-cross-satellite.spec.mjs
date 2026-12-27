import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { detectCrossSatelliteStaffAliasConflicts } from "../lib/staff-migrate-cross-satellite-preflight.ts";

describe("cross-satellite pending-staff alias preflight", () => {
  it("detects duplicate login claims for different orch users", () => {
    const conflicts = detectCrossSatelliteStaffAliasConflicts([
      {
        organizationId: "o1",
        kind: "LOGIN",
        normalizedValue: "dup",
        satelliteKey: "a",
        satelliteUserId: "1",
        orchestratorUserId: "u1",
      },
      {
        organizationId: "o1",
        kind: "LOGIN",
        normalizedValue: "dup",
        satelliteKey: "b",
        satelliteUserId: "2",
        orchestratorUserId: "u2",
      },
    ]);
    assert.equal(conflicts.length, 1);
  });
});