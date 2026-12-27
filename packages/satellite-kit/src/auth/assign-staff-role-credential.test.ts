import assert from "node:assert/strict";
import test from "node:test";
import { MANAGER_PROMOTION_PASSWORD_REQUIRED_MESSAGE } from "./staff-credential-class";
import { assignUserRoleWithStaffCredentialSync } from "./assign-staff-role-credential";

test("assignUserRoleWithStaffCredentialSync rejects promotion before local assign", async () => {
  let localCalled = false;
  await assert.rejects(
    () =>
      assignUserRoleWithStaffCredentialSync({
        organizationId: "770e8400-e29b-41d4-a716-446655440002",
        user: {
          id: "user-1",
          login: "waiter",
          controlPlaneUserId: "44444444-4444-4444-8444-444444444444",
          role: { id: "r1", code: "WAITER" },
        },
        nextRole: { id: "r2", code: "SHIFT_SUPERVISOR" },
        assignLocal: async () => {
          localCalled = true;
        },
      }),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.equal(err.message, MANAGER_PROMOTION_PASSWORD_REQUIRED_MESSAGE);
      return true;
    },
  );
  assert.equal(localCalled, false);
});