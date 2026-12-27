import assert from "node:assert/strict";
import test from "node:test";
import {
  STAFF_CREDENTIAL_CLASS,
  staffCredentialClassForRoleCode,
} from "./staff-credential-class";

test("manager/admin satellite roles map to MANAGER tier", () => {
  assert.equal(
    staffCredentialClassForRoleCode("Manager"),
    STAFF_CREDENTIAL_CLASS.MANAGER,
  );
  assert.equal(
    staffCredentialClassForRoleCode("Hotel_Admin"),
    STAFF_CREDENTIAL_CLASS.MANAGER,
  );
  assert.equal(
    staffCredentialClassForRoleCode("CLINIC_ADMIN"),
    STAFF_CREDENTIAL_CLASS.MANAGER,
  );
});

test("frontline roles stay STAFF tier", () => {
  assert.equal(
    staffCredentialClassForRoleCode("Receptionist"),
    STAFF_CREDENTIAL_CLASS.STAFF,
  );
  assert.equal(
    staffCredentialClassForRoleCode("FB_WAITER"),
    STAFF_CREDENTIAL_CLASS.STAFF,
  );
});