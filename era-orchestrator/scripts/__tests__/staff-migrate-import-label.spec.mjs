import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  recordStaffSatelliteImportLabel,
  staffSatelliteImportLabel,
} from "../lib/staff-migrate-import-label.ts";

describe("staff-migrate-import-label", () => {
  it("builds stable satellite labels", () => {
    assert.equal(
      staffSatelliteImportLabel("industry_clinic", "sat1"),
      "satellite:industry_clinic:sat1",
    );
  });

  it("recordStaffSatelliteImportLabel is idempotent", async () => {
    const created = [];
    const orch = {
      userStaffSatelliteImport: {
        findUnique: async () => (created.length ? { id: "x" } : null),
        create: async (args) => {
          created.push(args.data ?? args);
        },
      },
    };
    await recordStaffSatelliteImportLabel(orch, {
      userId: "u1",
      satelliteKey: "industry_clinic",
      satelliteUserId: "sat1",
    });
    await recordStaffSatelliteImportLabel(orch, {
      userId: "u1",
      satelliteKey: "industry_clinic",
      satelliteUserId: "sat1",
    });
    assert.equal(created.length, 1);
  });
});