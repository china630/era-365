import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { transferSatellitePasswordToOrchestrator } from "../lib/staff-migrate-credential-transfer.ts";

describe("transferSatellitePasswordToOrchestrator", () => {
  it("does not re-add alternate when label already transferred (revoked)", async () => {
    const calls = { create: 0, update: 0 };
    const orch = {
      user: {
        findUnique: async () => ({ passwordHash: "primary-hash" }),
      },
      userStaffPasswordCredential: {
        findFirst: async (args) => {
          if (args.where.label) {
            return {
              id: "c1",
              passwordHash: "old-sat-hash",
              revokedAt: new Date(),
            };
          }
          return null;
        },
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
    void calls;
  });

  it("records transfer label when promoting satellite hash to primary", async () => {
    const created = [];
    const orch = {
      user: {
        findUnique: async () => ({ passwordHash: "sso:no-password" }),
        update: async () => undefined,
      },
      userStaffPasswordCredential: {
        findFirst: async () => null,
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
    assert.ok(created.length >= 1);
  });

  it("skips resurrecting explicitly revoked hash without label", async () => {
    const orch = {
      user: {
        findUnique: async () => ({ passwordHash: "primary-hash" }),
      },
      userStaffPasswordCredential: {
        findFirst: async (args) => {
          if (args.where.passwordHash) {
            return { id: "c-revoked" };
          }
          return null;
        },
      },
    };
    const out = await transferSatellitePasswordToOrchestrator(orch, {
      userId: "u1",
      row: { id: "sat1", passwordHash: "revoked-hash" },
      satelliteKey: "industry_hotel_pms",
      dryRun: true,
    });
    assert.ok(out.conflicts.some((c) => c.includes("revoked-hash-not-restored")));
  });
});