import assert from "node:assert/strict";
import test from "node:test";
import { MANAGER_PROMOTION_PASSWORD_REQUIRED_MESSAGE } from "./staff-credential-class";
import { syncOrchestratorStaffTierOnRoleChange } from "./provision-orchestrator-staff";

test("syncOrchestratorStaffTierOnRoleChange rejects manager promotion without password", async () => {
  await assert.rejects(
    () =>
      syncOrchestratorStaffTierOnRoleChange({
        organizationId: "770e8400-e29b-41d4-a716-446655440002",
        login: "hstaff3",
        platformUserId: "44444444-4444-4444-8444-444444444444",
        previousRoleCode: "Receptionist",
        nextRoleCode: "Manager",
      }),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.equal(err.message, MANAGER_PROMOTION_PASSWORD_REQUIRED_MESSAGE);
      return true;
    },
  );
});