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

  it("promotes satellite hash to primary without recording import label in transfer", async () => {
    let updated = false;
    const orch = {
      user: {
        findUnique: async () => ({ passwordHash: "sso:no-password" }),
        update: async () => {
          updated = true;
        },
      },
      userStaffSatelliteImport: {
        findUnique: async () => null,
        create: async () => {
          throw new Error("import label is recorded by runner after row completes");
        },
      },
    };
    await transferSatellitePasswordToOrchestrator(orch, {
      userId: "u1",
      row: { id: "sat1", passwordHash: "pin-hash" },
      satelliteKey: "industry_clinic",
      dryRun: false,
    });
    assert.equal(updated, true);
  });

  it("keeps orch password when conflict resolution says keep-orch-password", async () => {
    const orch = {
      user: {
        findUnique: async () => ({ passwordHash: "primary-hash" }),
        update: async () => {
          throw new Error("should not update password");
        },
      },
      userStaffSatelliteImport: {
        findUnique: async () => null,
      },
    };
    const out = await transferSatellitePasswordToOrchestrator(orch, {
      userId: "74f4397c-21e3-43ad-bb9f-74cc7b0faa6d",
      row: { id: "cmummvsed0005sf6oyrn6kslk", passwordHash: "sat-hash" },
      satelliteKey: "industry_fnb_pos",
      dryRun: false,
      conflictResolution: {
        keepOrchestratorPasswordTriples: [
          {
            satelliteKey: "industry_fnb_pos",
            satelliteUserId: "cmummvsed0005sf6oyrn6kslk",
            orchestratorUserId: "74f4397c-21e3-43ad-bb9f-74cc7b0faa6d",
          },
        ],
      },
    });
    assert.equal(out.passwordConflicts, 0);
    assert.ok(out.conflicts.some((c) => c.includes("resolved-keep-orch")));
  });

  it("does not record import label for sso:no-password in transfer", async () => {
    const orch = {
      user: {
        findUnique: async () => ({ id: "u1" }),
      },
      userStaffSatelliteImport: {
        findUnique: async () => null,
        create: async () => {
          throw new Error("import label is recorded by runner after row completes");
        },
      },
    };
    const out = await transferSatellitePasswordToOrchestrator(orch, {
      userId: "u1",
      row: { id: "sat-sso", passwordHash: "sso:no-password" },
      satelliteKey: "industry_hotel_pms",
      dryRun: false,
    });
    assert.equal(out.passwordConflicts, 0);
  });

  it("skips user lookup for pending user create", async () => {
    const orch = {
      user: {
        findUnique: async () => {
          throw new Error("invalid uuid");
        },
      },
      userStaffSatelliteImport: {
        findUnique: async () => null,
      },
    };
    const out = await transferSatellitePasswordToOrchestrator(orch, {
      userId: "__pending_user_create__",
      row: { id: "new1", passwordHash: "pin-hash" },
      satelliteKey: "industry_clinic",
      dryRun: true,
      pendingUserCreate: true,
    });
    assert.equal(out.passwordConflicts, 0);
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