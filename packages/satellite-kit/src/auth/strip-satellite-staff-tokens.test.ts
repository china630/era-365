import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { stripSatelliteStaffTokensFromBody } from "./strip-satellite-staff-tokens";

describe("stripSatelliteStaffTokensFromBody", () => {
  it("removes bearer fields from login JSON", () => {
    const out = stripSatelliteStaffTokensFromBody({
      user: { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
      token: "jwt",
      accessToken: "a",
      refreshToken: "r",
    });
    assert.deepEqual(out, {
      user: { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
    });
    assert.equal("token" in out, false);
  });
});