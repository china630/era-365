import { describe, it, beforeEach, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import { runWithSatelliteTenant } from "../tenancy/satellite-tenant-context";
import {
  clearProcessOrganizationBind,
  resetOrganizationBindForTests,
} from "../tenancy/organization-bind-core";

const ORG = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const GPID = "11111111-1111-4111-8111-111111111111";
const TOKEN = "mdm-test-service-token-16ch"; // secrets-scan:allow test fixture MDM token

describe("person identity PersonAccessGrant belt", () => {
  const calls: Array<{ url: string; method: string; body?: string }> = [];

  beforeEach(() => {
    resetOrganizationBindForTests();
    clearProcessOrganizationBind();
    process.env.MDM_INTERNAL_SERVICE_TOKEN = TOKEN;
    calls.length = 0;
    mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";
      const body = typeof init?.body === "string" ? init.body : undefined;
      calls.push({ url, method, body });
      if (url.includes("/ops-profile")) {
        return new Response(
          JSON.stringify({
            globalPersonId: GPID,
            accessDenied: true,
            fullName: null,
            phoneMasked: null,
            identifiers: [],
          }),
          { status: 200 },
        );
      }
      if (url.includes("/access-grant")) {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      if (url.includes("/resolve")) {
        return new Response(JSON.stringify({ globalPersonId: GPID }), { status: 200 });
      }
      return new Response("not found", { status: 404 });
    });
  });

  afterEach(() => {
    mock.reset();
    delete process.env.MDM_INTERNAL_SERVICE_TOKEN;
    resetOrganizationBindForTests();
    clearProcessOrganizationBind();
  });

  it("resolve in tenant ALS sends organizationId on body (orchestrator upserts grant)", async () => {
    const { linkPersonIdentity } = await import("./person-identity.client");
    await runWithSatelliteTenant({ organizationId: ORG }, async () => {
      await linkPersonIdentity({ fin: "1234567", fullName: "Test Guest" });
    });
    const resolveCall = calls.find((c) => c.url.includes("/resolve"));
    assert.ok(resolveCall, "expected MDM resolve");
    const payload = JSON.parse(resolveCall.body ?? "{}") as { organizationId?: string };
    assert.equal(payload.organizationId, ORG);
    const grant = calls.find((c) => c.url.includes("/access-grant"));
    assert.equal(grant, undefined, "client must not duplicate server-side grant upsert");
  });

  it("ops-profile reports accessDenied before grant path is documented via backfill audit", async () => {
    const { getPersonOpsProfile } = await import("./person-identity.client");
    const profile = await getPersonOpsProfile(GPID, { organizationId: ORG });
    assert.ok(profile?.accessDenied);
  });
});