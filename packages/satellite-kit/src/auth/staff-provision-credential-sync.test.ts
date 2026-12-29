import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyStaffProvisionOrchestratorCredentialSync } from "./staff-provision-credential-sync";
import { StaffPinRequiredError } from "./staff-pin";

describe("applyStaffProvisionOrchestratorCredentialSync", () => {
  it("create with platformUserId and pinHash-only path links without plainPin", async () => {
    const result = await applyStaffProvisionOrchestratorCredentialSync({
      organizationId: "org",
      login: "alim-2005",
      nextRoleCode: "FB_WAITER",
      mode: "create",
      platformUserId: "550e8400-e29b-41d4-a716-446655440099",
    });
    assert.deepEqual(result, {
      controlPlaneUserId: "550e8400-e29b-41d4-a716-446655440099",
    });
  });

  it("create without platformUserId or plainPin throws", async () => {
    await assert.rejects(
      () =>
        applyStaffProvisionOrchestratorCredentialSync({
          organizationId: "org",
          login: "alim-2005",
          nextRoleCode: "FB_WAITER",
          mode: "create",
        }),
      (err) => err instanceof StaffPinRequiredError,
    );
  });
});