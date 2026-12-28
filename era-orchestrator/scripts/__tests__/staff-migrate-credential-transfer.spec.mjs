import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { transferSatellitePasswordToOrchestrator } from "../lib/staff-migrate-credential-transfer.ts";

describe("transferSatellitePasswordToOrchestrator", () => {
  it("does not change password when import label already exists", async () => {
    const orch = {
      user: {
        findUnique: async () => ({ passwordHash: "primary-hash" }),
        update: async () => {
          throw new Error("should not update");
        },
      },
      userStaffSatelliteImport: {
        findUnique: async () => ({ id: "imp1" }),
      },
    };
    const out = await transferSatellitePasswordToOrchestrator(orch, {
      userId: "u1",
      row: { id: "sat1", passwordHash: "old-sat-hash" },
      satelliteKey: "industry_hotel_pms",
      dryRun: false,
    });
    assert.equal(out.passwordConflicts, 0);
    assert.ok(
      out.conflicts.some((c) => c.includes("one-time-transfer-done")),
    );
  });

  it("records import label when promoting satellite hash to primary", async () => {
    const created = [];
    const orch = {
      user: {
        findUnique: async () => ({ passwordHash: "sso:no-password" }),
        update: async () => undefined,
      },
      userStaffSatelliteImport: {
        findUnique: async () => null,
        create: async (args) => {
          created.push(args.data ?? args);
        },
      },
    };
    await transferSatellitePasswordToOrchestrator(orch, {
      userId: "u1",
      row: { id: "sat1", passwordHash: "pin-hash" },
      satelliteKey: "industry_clinic",
      dryRun: false,
    });
    assert.equal(created.length, 1);
    assert.equal(created[0].label, "satellite:industry_clinic:sat1");
  });

  it("stops on orch primary conflict with different hash", async () => {
    const orch = {
      user: {
        findUnique: async () => ({ passwordHash: "primary-hash" }),
      },
      userStaffSatelliteImport: {
        findUnique: async () => null,
      },
    };
    const out = await transferSatellitePasswordToOrchestrator(orch, {
      userId: "u1",
      row: { id: "sat1", passwordHash: "other-hash" },
      satelliteKey: "industry_hotel_pms",
      dryRun: true,
    });
    assert.equal(out.passwordConflicts, 1);
    assert.ok(out.conflicts.some((c) => c.includes("password:conflict")));
  });
});