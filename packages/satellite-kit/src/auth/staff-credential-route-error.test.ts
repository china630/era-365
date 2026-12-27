import test from "node:test";
import assert from "node:assert/strict";
import { StaffCredentialSyncError } from "./provision-orchestrator-staff";
import { describeStaffCredentialRouteError } from "./staff-credential-route-error";
import { STAFF_CREDENTIAL_ERROR_CODE, throwStaffCredentialValidationError } from "./staff-credential-policy";

test("describeStaffCredentialRouteError maps validation errors to HTTP 400", () => {
  try {
    throwStaffCredentialValidationError(STAFF_CREDENTIAL_ERROR_CODE.MANAGER_PASSWORD_WEAK);
  } catch (err) {
    assert.deepEqual(describeStaffCredentialRouteError(err), {
      status: 400,
      body: {
        error: err instanceof Error ? err.message : "",
        code: STAFF_CREDENTIAL_ERROR_CODE.MANAGER_PASSWORD_WEAK,
      },
    });
  }
});

test("describeStaffCredentialRouteError maps orchestrator 400 bodies from sync errors", () => {
  const err = new StaffCredentialSyncError(
    JSON.stringify({
      statusCode: 400,
      message: "Complex password required for this role (minimum 8 characters, not a 4–8 digit PIN)",
    }),
  );
  const described = describeStaffCredentialRouteError(err);
  assert.equal(described?.status, 400);
  assert.equal(described?.body.code, STAFF_CREDENTIAL_ERROR_CODE.MANAGER_PASSWORD_WEAK);
});