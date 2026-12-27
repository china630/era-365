import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  loadStaffMigrateConflictResolution,
  shouldKeepOrchestratorPasswordOnConflict,
} from "../lib/staff-migrate-conflict-resolution.ts";

describe("staff-migrate conflict resolution", () => {
  it("parses keep-orch-password tokens from env shape", () => {
    const prev = process.env.STAFF_MIGRATE_CONFLICT_RESOLUTION;
    process.env.STAFF_MIGRATE_CONFLICT_RESOLUTION =
      "keep-orch-password:satellite:industry_fnb_pos:cmummvsed0005sf6oyrn6kslk," +
      "keep-orch-password:orch:74f4397c-21e3-43ad-bb9f-74cc7b0faa6d";
    const r = loadStaffMigrateConflictResolution();
    assert.ok(
      shouldKeepOrchestratorPasswordOnConflict(r, {
        userId: "74f4397c-21e3-43ad-bb9f-74cc7b0faa6d",
        satelliteKey: "industry_fnb_pos",
        satelliteUserId: "cmummvsed0005sf6oyrn6kslk",
      }),
    );
    if (prev === undefined) delete process.env.STAFF_MIGRATE_CONFLICT_RESOLUTION;
    else process.env.STAFF_MIGRATE_CONFLICT_RESOLUTION = prev;
  });
});