import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  existingControlPlaneUserIdForProvision,
  resolveStaffProvisionUserKeys,
} from "./staff-provision-user-keys";

const ORCH = "00000000-0000-4000-8000-000000000099";
const CUID = "clxy1234567890abcdefghij";

describe("existingControlPlaneUserIdForProvision", () => {
  it("returns undefined for legacy row without orch link", () => {
    assert.equal(
      existingControlPlaneUserIdForProvision({ controlPlaneUserId: null }),
      undefined,
    );
    assert.equal(existingControlPlaneUserIdForProvision(undefined), undefined);
  });

  it("returns orch uuid when present", () => {
    assert.equal(
      existingControlPlaneUserIdForProvision({ controlPlaneUserId: ORCH }),
      ORCH,
    );
  });
});

describe("resolveStaffProvisionUserKeys", () => {
  it("uses orchestrator id for create", () => {
    assert.deepEqual(
      resolveStaffProvisionUserKeys({
        mode: "create",
        controlPlaneUserId: ORCH,
      }),
      { userId: ORCH, controlPlaneUserId: ORCH },
    );
  });

  it("requires matching id on update after migration", () => {
    assert.deepEqual(
      resolveStaffProvisionUserKeys({
        mode: "update",
        existingUserId: ORCH,
        controlPlaneUserId: ORCH,
      }),
      { userId: ORCH, controlPlaneUserId: ORCH },
    );
  });

  it("keeps legacy local cuid PK on update and syncs controlPlaneUserId", () => {
    assert.deepEqual(
      resolveStaffProvisionUserKeys({
        mode: "update",
        existingUserId: CUID,
        controlPlaneUserId: ORCH,
      }),
      { userId: CUID, controlPlaneUserId: ORCH },
    );
  });
});