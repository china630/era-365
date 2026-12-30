import { describe, it, beforeEach, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import {
  clearProcessOrganizationBind,
  resetOrganizationBindForTests,
  setRuntimeOrganizationId,
} from "../tenancy/organization-bind-core";
import { runWithSatelliteTenant } from "../tenancy/satellite-tenant-context";

const REQ_ORG = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BIND_ORG = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("financeFxPreview organization scope", () => {
  afterEach(() => {
    mock.reset();
    resetOrganizationBindForTests();
    clearProcessOrganizationBind();
    delete process.env.SATELLITE_EVENT_SERVICE_TOKEN;
  });

  const FX_TOKEN = "fx-test-service-token-16ch"; // secrets-scan:allow test fixture S2S token

  beforeEach(() => {
    process.env.SATELLITE_EVENT_SERVICE_TOKEN = FX_TOKEN;
  });

  it("uses request ALS org only — not process bind when peek is set", async () => {
    let seenOrg: string | undefined;
    mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (!url.includes("/fx/convert")) {
        return new Response("{}", { status: 404 });
      }
      const headers = init?.headers as Record<string, string> | undefined;
      seenOrg = headers?.["X-Organization-Id"];
      return new Response(
        JSON.stringify({
          from: "USD",
          to: "AZN",
          amount: 1,
          result: 1.7,
          rateDate: "2026-01-01",
          source: "test",
          isFallback: false,
        }),
        { status: 200 },
      );
    });
    setRuntimeOrganizationId(BIND_ORG);
    const { financeFxPreview } = await import("./finance-handoffs.client");
    await runWithSatelliteTenant({ organizationId: REQ_ORG }, async () => {
      const preview = await financeFxPreview({ from: "USD", amount: 1 });
      assert.equal(preview.result, 1.7);
    });
    assert.equal(seenOrg, REQ_ORG);
  });

  it("without request org does not fall back to process bind", async () => {
    let fetchCalls = 0;
    mock.method(globalThis, "fetch", async () => {
      fetchCalls += 1;
      return new Response("{}", { status: 200 });
    });
    setRuntimeOrganizationId(BIND_ORG);
    const { financeFxPreview } = await import("./finance-handoffs.client");
    await assert.rejects(
      () => financeFxPreview({ from: "USD", amount: 1 }),
      /FX preview unavailable/,
    );
    assert.equal(fetchCalls, 0);
  });
});