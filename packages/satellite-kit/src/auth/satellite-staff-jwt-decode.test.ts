import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { assertSafeStaffAuthRedirectPath } from "./satellite-staff-jwt-decode";

describe("assertSafeStaffAuthRedirectPath", () => {
  it("rejects protocol-relative redirects", () => {
    assert.equal(assertSafeStaffAuthRedirectPath("//evil.example/phish"), null);
  });

  it("allows same-origin paths", () => {
    assert.equal(assertSafeStaffAuthRedirectPath("/home"), "/home");
  });
});