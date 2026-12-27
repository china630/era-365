import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { stripSatelliteStaffTokensFromBody } from "./strip-satellite-staff-tokens.js";
import { wantsStaffLoginTokenInBody } from "./staff-standalone-token.js";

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

describe("wantsStaffLoginTokenInBody", () => {
  it("returns true for legacy login body shape", () => {
    assert.equal(
      wantsStaffLoginTokenInBody(undefined, { login: "nurse1", password: "x" }),
      true,
    );
  });

  it("returns false for browser navigate", () => {
    const h = new Headers({ "sec-fetch-mode": "navigate", "user-agent": "Mozilla/5.0" });
    assert.equal(wantsStaffLoginTokenInBody(h, { identifier: "a@b.c" }), false);
  });
});