import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  resolveStaffProvisionUserKeys,
  StaffProvisionLegacyLocalUserIdError,
} from "./staff-provision-user-keys";

const ORCH = "00000000-0000-4000-8000-000000000099";
const CUID = "clxy1234567890abcdefghij";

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

  it("rejects legacy local cuid without SQL migration", () => {
    assert.throws(
      () =>
        resolveStaffProvisionUserKeys({
          mode: "update",
          existingUserId: CUID,
          controlPlaneUserId: ORCH,
        }),
      StaffProvisionLegacyLocalUserIdError,
    );
  });
});