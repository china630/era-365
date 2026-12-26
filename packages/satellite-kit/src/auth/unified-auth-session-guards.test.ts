import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { SignJWT } from "jose";
import {
  authCookieName,
  signSatelliteSession,
  verifySatelliteSession,
} from "./session";
import { resolveStaffSessionAccessCookieName } from "./satellite-staff-cookie-names";
import { readSatelliteStaffSession } from "./get-satellite-session";
import { setSatelliteStaffSessionCookies } from "./satellite-staff-express-cookies";

describe("unified auth session guards", () => {
  const prevSecret = process.env.AUTH_JWT_SECRET;
  const prevStaffKey = process.env.STAFF_SESSION_SERVICE_KEY;
  const prevAuthCookie = process.env.AUTH_COOKIE_NAME;

  beforeEach(() => {
    process.env.AUTH_JWT_SECRET = "test-secret-at-least-16-chars"; // secrets-scan:allow test fixture AUTH_JWT_SECRET
  });

  afterEach(() => {
    if (prevSecret === undefined) delete process.env.AUTH_JWT_SECRET;
    else process.env.AUTH_JWT_SECRET = prevSecret;
    if (prevStaffKey === undefined) delete process.env.STAFF_SESSION_SERVICE_KEY;
    else process.env.STAFF_SESSION_SERVICE_KEY = prevStaffKey;
    if (prevAuthCookie === undefined) delete process.env.AUTH_COOKIE_NAME;
    else process.env.AUTH_COOKIE_NAME = prevAuthCookie;
  });

  it("resolves era_<service>_session from STAFF_SESSION_SERVICE_KEY", () => {
    process.env.STAFF_SESSION_SERVICE_KEY = "industry_crm";
    delete process.env.AUTH_COOKIE_NAME;
    assert.equal(resolveStaffSessionAccessCookieName(), "era_crm_session");
    assert.equal(authCookieName(), "era_crm_session");
  });

  it("rejects refresh JWT used as access token", async () => {
    const key = new TextEncoder().encode(process.env.AUTH_JWT_SECRET);
    const refreshAsAccess = await new SignJWT({ typ: "refresh", sessionVersion: 0 })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("user-1")
      .setExpirationTime("1h")
      .sign(key);
    await assert.rejects(() => verifySatelliteSession(refreshAsAccess), /Refresh token/);
  });

  it("enforces sessionVersion from loadUser", async () => {
    const access = await signSatelliteSession({
      sub: "orch-uuid",
      login: "a",
      role: "ADMIN",
      fullName: "A",
      organizationId: "org-1",
      sessionVersion: 3,
    });
    const cookies = {
      get: (name: string) =>
        name === authCookieName() ? { value: access } : undefined,
    };
    const headers = { get: () => null };

    const live = await readSatelliteStaffSession({
      cookies,
      headers,
      billingGate: false,
      loadUser: async () => ({
        organizationId: "org-1",
        active: true,
        sessionVersion: 3,
      }),
    });
    assert.ok(live);

    const stale = await readSatelliteStaffSession({
      cookies,
      headers,
      billingGate: false,
      loadUser: async () => ({
        organizationId: "org-1",
        active: true,
        sessionVersion: 99,
      }),
    });
    assert.equal(stale, null);
  });

  it("sets Express cookie maxAge in milliseconds", () => {
    const calls: Array<{ name: string; opts: Record<string, unknown> }> = [];
    const res = {
      cookie(name: string, _val: string, opts: Record<string, unknown>) {
        calls.push({ name, opts });
      },
      clearCookie() {},
    };
    setSatelliteStaffSessionCookies(res, "industry_crm", {
      accessToken: "a",
      refreshToken: "r",
    });
    const access = calls.find((c) => c.name === "era_crm_session");
    assert.ok(access);
    const maxAge = access!.opts.maxAge;
    assert.equal(typeof maxAge, "number");
    assert.ok((maxAge as number) > 60_000);
  });
});