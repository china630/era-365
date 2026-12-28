import assert from "node:assert/strict";
import test from "node:test";
import { STAFF_CREDENTIAL_ERROR_CODE } from "./staff-credential-policy";
import { syncOrchestratorStaffTierOnRoleChange } from "./provision-orchestrator-staff";

test("syncOrchestratorStaffTierOnRoleChange rejects manager promotion without password", async () => {
  await assert.rejects(
    () =>
      syncOrchestratorStaffTierOnRoleChange({
        organizationId: "770e8400-e29b-41d4-a716-446655440002",
        login: "hstaff3",
        platformUserId: "44444444-4444-4444-8444-444444444444",
        previousRoleCode: "FB_WAITER",
        nextRoleCode: "FB_MANAGER",
        client: {
          controlPlaneBaseUrl: "http://cp.test",
          serviceToken: "t",
          fetchImpl: async () =>
            new Response(
              JSON.stringify({
                message: "Manager promotion requires a new complex password in the same request (minimum 8 characters, not a 4–8 digit PIN)",
                statusCode: 400,
              }),
              { status: 400 },
            ),
        },
      }),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.equal(
        (err as { code?: string }).code,
        STAFF_CREDENTIAL_ERROR_CODE.MANAGER_PROMOTION_PASSWORD_REQUIRED,
      );
      return true;
    },
  );
});

test("syncOrchestratorStaffTierOnRoleChange accepts tier sync when orchestrator already MANAGER", async () => {
  const result = await syncOrchestratorStaffTierOnRoleChange({
    organizationId: "770e8400-e29b-41d4-a716-446655440002",
    login: "hstaff3",
    platformUserId: "44444444-4444-4444-8444-444444444444",
    previousRoleCode: "FB_WAITER",
    nextRoleCode: "FB_MANAGER",
    client: {
      controlPlaneBaseUrl: "http://cp.test",
      serviceToken: "t",
      fetchImpl: async () =>
        new Response(JSON.stringify({ userId: "44444444-4444-4444-8444-444444444444", sessionVersion: 2 }), {
          status: 200,
        }),
    },
  });
  assert.equal(result.sessionVersion, 2);
});