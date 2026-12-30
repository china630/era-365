import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildSatelliteStaffLogoutForwardHeaders,
} from "./satellite-staff-bff-logout";

describe("buildSatelliteStaffLogoutForwardHeaders", () => {
  it("includes access and refresh cookie names for the service", () => {
    const headers = buildSatelliteStaffLogoutForwardHeaders({
      service: "industry_hotel_pms",
      accessToken: "access-jwt",
      refreshToken: "refresh-jwt",
    });
    assert.ok(headers?.Cookie?.includes("era_hotel_session=access-jwt"));
    assert.ok(headers?.Cookie?.includes("era_hotel_refresh=refresh-jwt"));
  });

  it("forwards refresh only when access is expired (logout must still revoke)", () => {
    const headers = buildSatelliteStaffLogoutForwardHeaders({
      service: "industry_fnb_pos",
      accessToken: null,
      refreshToken: "refresh-only",
    });
    assert.match(headers?.Cookie ?? "", /era_fnb_refresh=refresh-only/);
    assert.doesNotMatch(headers?.Cookie ?? "", /era_fnb_session=/);
  });
});