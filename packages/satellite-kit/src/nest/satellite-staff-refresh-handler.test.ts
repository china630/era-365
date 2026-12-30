import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  signSatelliteRefreshToken,
} from "../auth/satellite-staff-refresh";
import {
  satelliteStaffAccessCookieName,
  satelliteStaffRefreshCookieName,
} from "../auth/satellite-staff-cookie-names";
import { clearProcessOrganizationBind } from "../tenancy/organization-bind-runtime";
import { resolveSatelliteTenantOrgId } from "../tenancy/satellite-tenant-context";
import { authCookieName } from "../auth/session";
import { handleSatelliteStaffRefreshRequest } from "./satellite-staff-refresh-handler";

describe("handleSatelliteStaffRefreshRequest", () => {
  const service = "industry_crm" as const;
  const prevSecret = process.env.AUTH_JWT_SECRET;

  beforeEach(() => {
    process.env.AUTH_JWT_SECRET = "test-secret-at-least-16-chars"; // secrets-scan:allow test fixture AUTH_JWT_SECRET
  });

  afterEach(() => {
    if (prevSecret === undefined) delete process.env.AUTH_JWT_SECRET;
    else process.env.AUTH_JWT_SECRET = prevSecret;
  });

  it("reads refresh token from Cookie header when req.cookies is missing", async () => {
    const refresh = await signSatelliteRefreshToken({
      sub: "orch-user-id",
      organizationId: "org-1",
      sessionVersion: 2,
    });
    const name = satelliteStaffRefreshCookieName(service);
    const cookiesSet: string[] = [];
    const res = {
      cookie(n: string) {
        cookiesSet.push(n);
      },
      clearCookie() {},
    };
    const result = await handleSatelliteStaffRefreshRequest({
      service,
      res,
      req: {
        headers: { cookie: `${name}=${refresh}` },
      },
      loadUserForRefresh: async () => ({
        id: "local-cuid",
        active: true,
        sessionVersion: 2,
        sessionPayload: {
          sub: "orch-user-id",
          login: "u",
          role: "ADMIN",
          fullName: "U",
          organizationId: "org-1",
        },
      }),
    });
    assert.equal(result.ok, true);
    assert.ok(cookiesSet.length >= 1);
  });

  it("runs loadUserForRefresh inside ALS from refresh token org (SHARED, no process bind)", async () => {
    clearProcessOrganizationBind();
    const refresh = await signSatelliteRefreshToken({
      sub: "orch-user-id",
      organizationId: "org-shared-a",
      sessionVersion: 1,
    });
    const name = satelliteStaffRefreshCookieName(service);
    let tenantDuringLoad: string | null = null;
    const result = await handleSatelliteStaffRefreshRequest({
      service,
      res: { cookie() {}, clearCookie() {} },
      req: { headers: { cookie: `${name}=${refresh}` } },
      loadUserForRefresh: async (_sub, organizationId) => {
        tenantDuringLoad = resolveSatelliteTenantOrgId();
        assert.equal(organizationId, "org-shared-a");
        return {
          id: "local-cuid",
          active: true,
          sessionVersion: 1,
          sessionPayload: {
            sub: "orch-user-id",
            login: "u",
            role: "ADMIN",
            fullName: "U",
            organizationId: "org-shared-a",
          },
        };
      },
    });
    assert.equal(result.ok, true);
    assert.equal(tenantDuringLoad, "org-shared-a");
  });

  it("uses refresh token sub when sessionPayload omits sub (legacy loaders)", async () => {
    const refresh = await signSatelliteRefreshToken({
      sub: "orch-user-id",
      organizationId: "org-1",
      sessionVersion: 2,
    });
    const name = satelliteStaffRefreshCookieName(service);
    let issuedAccess = "";
    const res = {
      cookie(n: string, v: string) {
        if (n === satelliteStaffAccessCookieName(service)) issuedAccess = v;
      },
      clearCookie() {},
    };
    const result = await handleSatelliteStaffRefreshRequest({
      service,
      res,
      req: { headers: { cookie: `${name}=${refresh}` } },
      loadUserForRefresh: async () => ({
        id: "local-cuid",
        active: true,
        sessionVersion: 2,
        sessionPayload: {
          login: "u",
          role: "ADMIN",
          fullName: "U",
          organizationId: "org-1",
        },
      }),
    });
    assert.equal(result.ok, true);
    assert.ok(issuedAccess.length > 10);
    const { verifySatelliteSession } = await import("../auth/session");
    const claims = await verifySatelliteSession(issuedAccess);
    assert.equal(claims.sub, "orch-user-id");
  });
});