import assert from "node:assert/strict";
import { SignJWT } from "jose";
import { describe, it, beforeEach, afterEach } from "node:test";
import { authCookieName, signSatelliteSession, verifyStaffAccessSession } from "../auth/session";
import { signBuyerSession } from "../auth/buyer-session";
import { configureSupportBff } from "./support-bff-bindings";
import { proxySupportStaffBff } from "./support-bff-core";

describe("support BFF staff session regression", () => {
  const prevSecret = process.env.AUTH_JWT_SECRET;
  const prevStaffKey = process.env.STAFF_SESSION_SERVICE_KEY;
  const prevCpToken = process.env.SATELLITE_EVENT_SERVICE_TOKEN;
  const prevCpUrl = process.env.CONTROL_PLANE_URL;

  beforeEach(() => {
    process.env.AUTH_JWT_SECRET = "test-secret-at-least-16-chars"; // secrets-scan:allow test fixture AUTH_JWT_SECRET
    process.env.STAFF_SESSION_SERVICE_KEY = "industry_crm";
    configureSupportBff({
      satelliteKey: "industry_crm",
      loadStaffUser: async () => ({
        organizationId: "org-1",
        active: true,
        sessionVersion: 2,
      }),
    });
  });

  afterEach(() => {
    if (prevSecret === undefined) delete process.env.AUTH_JWT_SECRET;
    else process.env.AUTH_JWT_SECRET = prevSecret;
    if (prevStaffKey === undefined) delete process.env.STAFF_SESSION_SERVICE_KEY;
    else process.env.STAFF_SESSION_SERVICE_KEY = prevStaffKey;
    if (prevCpToken === undefined) delete process.env.SATELLITE_EVENT_SERVICE_TOKEN;
    else process.env.SATELLITE_EVENT_SERVICE_TOKEN = prevCpToken;
    if (prevCpUrl === undefined) delete process.env.CONTROL_PLANE_URL;
    else process.env.CONTROL_PLANE_URL = prevCpUrl;
  });

  it("verifyStaffAccessSession rejects buyer contour JWT", async () => {
    const buyer = await signBuyerSession({
      sub: "buyer-1",
      actor: "buyer",
      email: "b@test",
      fullName: "B",
      organizationId: "org-1",
      counterpartyId: "cp-1",
    });
    await assert.rejects(() => verifyStaffAccessSession(buyer), /External contour/);
  });

  it("proxySupportStaffBff rejects stale sessionVersion before minting CP tokens", async () => {
    configureSupportBff({
      satelliteKey: "industry_crm",
      loadStaffUser: async () => ({
        organizationId: "org-1",
        active: true,
        sessionVersion: 99,
      }),
    });
    const access = await signSatelliteSession({
      sub: "u-1",
      login: "a",
      role: "ADMIN",
      fullName: "A",
      organizationId: "org-1",
      sessionVersion: 1,
    });
    const res = await proxySupportStaffBff({
      headers: new Headers({ cookie: `${authCookieName()}=${access}` }),
      method: "GET",
      pathSegments: ["v1", "support", "conversations"],
    });
    assert.equal(res.status, 401);
  });

  it("overwrites client satellite on conversation create", async () => {
    configureSupportBff({
      satelliteKey: "industry_wholesale",
      loadStaffUser: async () => ({
        organizationId: "org-1",
        active: true,
        sessionVersion: 0,
      }),
    });
    const access = await signSatelliteSession({
      sub: "u-1",
      login: "a",
      role: "ADMIN",
      fullName: "A",
      organizationId: "org-1",
      sessionVersion: 0,
    });

    let seenBody = "";
    const prevFetch = globalThis.fetch;
    process.env.CONTROL_PLANE_URL = "http://cp.test";
    process.env.CONTROL_PLANE_URL = "http://cp.test";
    process.env.SATELLITE_EVENT_SERVICE_TOKEN = "svc-token-16chars!!"; // secrets-scan:allow test fixture

    globalThis.fetch = async (input, init) => {
      const url = String(input);
      if (url.includes("/internal/v1/auth/mint-staff-cp-session")) {
        return new Response(JSON.stringify({ accessToken: "cp-at", refreshToken: "cp-rt" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      seenBody = init?.body ? new TextDecoder().decode(init.body as ArrayBuffer) : "";
      return new Response(JSON.stringify({ id: "conv-1" }), {
        status: 201,
        headers: { "content-type": "application/json" },
      });
    };

    try {
      const res = await proxySupportStaffBff({
        headers: new Headers({
          cookie: `${authCookieName()}=${access}`,
          "content-type": "application/json",
        }),
        method: "POST",
        pathSegments: ["v1", "support", "conversations"],
        body: new TextEncoder().encode(
          JSON.stringify({ satellite: "industry_crm", pagePath: "/" }),
        ).buffer,
      });
      assert.equal(res.status, 201);
      const parsed = JSON.parse(seenBody) as { satellite?: string };
      assert.equal(parsed.satellite, "industry_wholesale");
    } finally {
      globalThis.fetch = prevFetch;
      if (prevCpUrl === undefined) delete process.env.CONTROL_PLANE_URL;
      else process.env.CONTROL_PLANE_URL = prevCpUrl;
      if (prevCpToken === undefined) delete process.env.SATELLITE_EVENT_SERVICE_TOKEN;
      else process.env.SATELLITE_EVENT_SERVICE_TOKEN = prevCpToken;
    }
  });
});