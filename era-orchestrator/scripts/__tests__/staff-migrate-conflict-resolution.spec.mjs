import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  loadStaffMigrateConflictResolution,
  loadStaffMigrateConflictResolutionWithDefaults,
  shouldKeepOrchestratorPasswordOnConflict,
} from "../lib/staff-migrate-conflict-resolution.ts";

describe("staff-migrate conflict resolution", () => {
  it("parses keep-orch-password tokens from env shape", () => {
    const prev = process.env.STAFF_MIGRATE_CONFLICT_RESOLUTION;
    process.env.STAFF_MIGRATE_CONFLICT_RESOLUTION =
      "keep-orch-password:satellite:industry_fnb_pos:cmummvsed0005sf6oyrn6kslk:74f4397c-21e3-43ad-bb9f-74cc7b0faa6d";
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

  it("default triple matches only the approved fnb row and orch user", () => {
    const prev = process.env.STAFF_MIGRATE_CONFLICT_RESOLUTION;
    const prevSkip = process.env.STAFF_MIGRATE_SKIP_DEFAULT_CONFLICTS;
    delete process.env.STAFF_MIGRATE_CONFLICT_RESOLUTION;
    delete process.env.STAFF_MIGRATE_SKIP_DEFAULT_CONFLICTS;
    const r = loadStaffMigrateConflictResolutionWithDefaults();
    assert.equal(
      shouldKeepOrchestratorPasswordOnConflict(r, {
        userId: "74f4397c-21e3-43ad-bb9f-74cc7b0faa6d",
        satelliteKey: "industry_fnb_pos",
        satelliteUserId: "cmummvsed0005sf6oyrn6kslk",
      }),
      true,
    );
    assert.equal(
      shouldKeepOrchestratorPasswordOnConflict(r, {
        userId: "74f4397c-21e3-43ad-bb9f-74cc7b0faa6d",
        satelliteKey: "industry_clinic",
        satelliteUserId: "other",
      }),
      false,
    );
    if (prev === undefined) delete process.env.STAFF_MIGRATE_CONFLICT_RESOLUTION;
    else process.env.STAFF_MIGRATE_CONFLICT_RESOLUTION = prev;
    if (prevSkip === undefined) delete process.env.STAFF_MIGRATE_SKIP_DEFAULT_CONFLICTS;
    else process.env.STAFF_MIGRATE_SKIP_DEFAULT_CONFLICTS = prevSkip;
  });
});