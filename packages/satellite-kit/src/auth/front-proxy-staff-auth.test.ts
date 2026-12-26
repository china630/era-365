import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  isSatelliteStaffAuthBffPath,
  satelliteFrontOriginForPath,
} from "./front-proxy-staff-auth";

describe("front-proxy-staff-auth", () => {
  it("routes staff BFF paths to Next upstream", () => {
    assert.equal(isSatelliteStaffAuthBffPath("/api/auth/login"), true);
    assert.equal(isSatelliteStaffAuthBffPath("/api/auth/sso/exchange"), true);
    assert.equal(
      satelliteFrontOriginForPath(
        "/api/auth/session",
        "http://next",
        "http://nest",
      ),
      "http://next",
    );
  });

  it("keeps agency SSO on Nest", () => {
    assert.equal(
      isSatelliteStaffAuthBffPath("/api/auth/agency-sso/exchange"),
      false,
    );
    assert.equal(
      satelliteFrontOriginForPath(
        "/api/auth/agency-sso/exchange",
        "http://next",
        "http://nest",
      ),
      "http://nest",
    );
  });

  it("keeps refresh-permissions on Nest", () => {
    assert.equal(
      isSatelliteStaffAuthBffPath("/api/auth/session/refresh-permissions"),
      false,
    );
  });

  it("keeps /api/auth/me and switch-organization on Nest", () => {
    assert.equal(isSatelliteStaffAuthBffPath("/api/auth/me"), false);
    assert.equal(isSatelliteStaffAuthBffPath("/api/auth/switch-organization"), false);
    assert.equal(
      satelliteFrontOriginForPath("/api/auth/me", "http://next", "http://nest"),
      "http://nest",
    );
  });
});