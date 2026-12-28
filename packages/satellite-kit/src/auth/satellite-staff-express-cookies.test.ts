import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { setSatelliteStaffSessionCookiesForClient } from "./satellite-staff-express-cookies";
import { wantsLabLegacyStaffSessionCookies } from "./staff-standalone-token";

describe("standalone cookie detection + legacy cookies", () => {
  it("detects lab connector from raw Express-style headers (no .get)", () => {
    const headers = { "user-agent": "era-lab-connector/2.0" };
    assert.equal(wantsLabLegacyStaffSessionCookies(headers), true);
  });

  it("sets era_session for lab connector refresh", () => {
    const names: string[] = [];
    const res = {
      cookie(name: string) {
        names.push(name);
      },
      clearCookie() {},
    };
    setSatelliteStaffSessionCookiesForClient(
      res,
      "industry_clinic",
      { accessToken: "access", refreshToken: "refresh" },
      { "user-agent": "era-lab-connector/2.0" },
    );
    assert.ok(names.includes("era_clinic_session"));
    assert.ok(names.includes("era_session"));
  });

  it("does not set era_session for browser mozilla headers", () => {
    const names: string[] = [];
    const res = {
      cookie(name: string) {
        names.push(name);
      },
      clearCookie() {},
    };
    setSatelliteStaffSessionCookiesForClient(
      res,
      "industry_clinic",
      { accessToken: "access", refreshToken: "refresh" },
      { "user-agent": "Mozilla/5.0", "sec-fetch-mode": "cors" },
    );
    assert.ok(names.includes("era_clinic_session"));
    assert.equal(names.includes("era_session"), false);
  });
});