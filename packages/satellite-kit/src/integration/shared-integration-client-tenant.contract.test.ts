/**
 * SHARED contract harness (kit): workforce, MDM, platform catalog, and fiscal
 * clients must read organizationId from request ALS when the process bind is cleared.
 * Satellites reuse this pattern; F&B reference: era-fnb-pos/__tests__/fnb-shared-auth-tenant-flow.spec.ts
 */
import { describe, it, beforeEach, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import {
  clearProcessOrganizationBind,
  resetOrganizationBindForTests,
  setRuntimeOrganizationId,
} from "../tenancy/organization-bind-core";
import { runWithSatelliteTenant } from "../tenancy/satellite-tenant-context";

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ORG_STALE = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const SERVICE_TOKEN = "contract-test-service-token-16ch"; // secrets-scan:allow test fixture S2S token

describe("SHARED integration client tenant contract", () => {
  let fetchCalls: Array<{ url: string; init?: RequestInit }>;

  beforeEach(() => {
    resetOrganizationBindForTests();
    clearProcessOrganizationBind();
    setRuntimeOrganizationId(ORG_STALE);
    process.env.SATELLITE_EVENT_SERVICE_TOKEN = SERVICE_TOKEN;
    process.env.MDM_INTERNAL_SERVICE_TOKEN = SERVICE_TOKEN;
    process.env.ORCHESTRATOR_URL = "http://orch.test";
    fetchCalls = [];
    mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      fetchCalls.push({ url, init });
      const bodyText =
        typeof init?.body === "string" ? init.body : init?.body?.toString?.() ?? "";
      if (url.includes("/workforce/policy")) {
        return new Response(
          JSON.stringify({
            hireMode: "disabled",
            workforceModuleActive: false,
            hrModuleActive: false,
            satelliteEntitled: false,
          }),
          { status: 200 },
        );
      }
      if (url.includes("/platform/v1/catalog")) {
        return new Response(JSON.stringify({ version: "1", items: [] }), { status: 200 });
      }
      if (url.includes("/mdm/persons/resolve")) {
        return new Response(JSON.stringify({ globalPersonId: "gp-1" }), { status: 200 });
      }
      if (bodyText.includes("noop")) {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response("not found", { status: 404 });
    });
  });

  afterEach(() => {
    mock.reset();
    resetOrganizationBindForTests();
    clearProcessOrganizationBind();
    delete process.env.SATELLITE_EVENT_SERVICE_TOKEN;
    delete process.env.MDM_INTERNAL_SERVICE_TOKEN;
    delete process.env.ORCHESTRATOR_URL;
  });

  function headerOrg(init?: RequestInit): string | undefined {
    const headers = init?.headers as Record<string, string> | undefined;
    return headers?.["X-Organization-Id"] ?? headers?.["x-organization-id"];
  }

  it("fetchWorkforcePolicy uses ALS org, not stale process bind", async () => {
    const { fetchWorkforcePolicy } = await import("./workforce-policy.client");
    await runWithSatelliteTenant({ organizationId: ORG_A }, async () => {
      await fetchWorkforcePolicy("industry_clinic");
    });
    const last = fetchCalls.filter((c) => c.url.includes("workforce/policy")).pop();
    assert.ok(last);
    assert.equal(headerOrg(last.init), ORG_A);
    assert.match(last.url, new RegExp(`organizationId=${ORG_A}`));

    fetchCalls.length = 0;
    await runWithSatelliteTenant({ organizationId: ORG_B }, async () => {
      await fetchWorkforcePolicy("industry_clinic");
    });
    const lastB = fetchCalls.filter((c) => c.url.includes("workforce/policy")).pop();
    assert.ok(lastB);
    assert.equal(headerOrg(lastB.init), ORG_B);
  });

  it("platformCatalogGet uses ALS org", async () => {
    const { platformCatalogGet } = await import("./platform-catalog.client");
    await runWithSatelliteTenant({ organizationId: ORG_A }, async () => {
      await platformCatalogGet("/icd10?take=1");
    });
    const last = fetchCalls.filter((c) => c.url.includes("/catalog")).pop();
    assert.ok(last);
    assert.equal(headerOrg(last.init), ORG_A);
  });

  it("resolvePersonIdentity embeds ALS org in JSON body", async () => {
    const { resolvePersonIdentity } = await import("./person-identity.client");
    await runWithSatelliteTenant({ organizationId: ORG_B }, async () => {
      await resolvePersonIdentity({ fin: "1234567", fullName: "Test User" });
    });
    const last = fetchCalls.filter((c) => c.url.includes("/mdm/persons/resolve")).pop();
    assert.ok(last);
    const body = JSON.parse(String(last.init?.body)) as { organizationId?: string };
    assert.equal(body.organizationId, ORG_B);
  });

  it("listDevicesForSatellite scopes fiscal device lookup to ALS org", async () => {
    const { resetDeviceDirectoryForTests } = await import("@era/fiscal");
    const { hydrateFiscalDevicesFromSync } = await import("./fiscal-device-hydrate");
    const { listDevicesForSatellite } = await import("./satellite-fiscal");
    resetDeviceDirectoryForTests();
    hydrateFiscalDevicesFromSync(ORG_A, [
      {
        id: "11111111-1111-1111-1111-111111111111",
        organizationId: ORG_A,
        kind: "FISCAL_KKM",
        providerId: "mock",
        label: "A",
        status: "active",
      },
    ]);
    hydrateFiscalDevicesFromSync(ORG_B, [
      {
        id: "22222222-2222-2222-2222-222222222222",
        organizationId: ORG_B,
        kind: "FISCAL_KKM",
        providerId: "mock",
        label: "B",
        status: "active",
      },
    ]);
    const inA = runWithSatelliteTenant({ organizationId: ORG_A }, () =>
      listDevicesForSatellite({ kind: "FISCAL_KKM" }),
    );
    assert.equal(inA.length, 1);
    assert.equal(inA[0]?.label, "A");
    const inB = runWithSatelliteTenant({ organizationId: ORG_B }, () =>
      listDevicesForSatellite({ kind: "FISCAL_KKM" }),
    );
    assert.equal(inB.length, 1);
    assert.equal(inB[0]?.label, "B");
    resetDeviceDirectoryForTests();
  });
});