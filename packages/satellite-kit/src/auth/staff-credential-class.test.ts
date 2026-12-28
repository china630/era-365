import assert from "node:assert/strict";
import test from "node:test";
import {
  STAFF_CREDENTIAL_CLASS,
  isPromotionToManagerCredentialTier,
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

test("detects promotion to manager tier", () => {
  assert.equal(
    isPromotionToManagerCredentialTier("Receptionist", "Manager"),
    true,
  );
  assert.equal(isPromotionToManagerCredentialTier("Manager", "Manager"), false);
  assert.equal(
    isPromotionToManagerCredentialTier("Manager", "Receptionist"),
    false,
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