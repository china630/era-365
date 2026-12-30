import { describe, it, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import {
  clearProcessOrganizationBind,
  resetOrganizationBindForTests,
  setRuntimeOrganizationId,
} from "../tenancy/organization-bind-core";
import { runWithSatelliteTenant } from "../tenancy/satellite-tenant-context";

const DEDICATED_ORG = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const REQ_ORG = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

describe("production calendar orchestrator gate", () => {
  afterEach(() => {
    mock.reset();
    resetOrganizationBindForTests();
    clearProcessOrganizationBind();
    delete process.env.ERA_PRODUCTION_CALENDAR_VIA_ORCH;
    delete process.env.SATELLITE_EVENT_SERVICE_TOKEN;
  });

  it("defaults off with request ALS — no catalog fetch, weekend fallback", async () => {
    delete process.env.ERA_PRODUCTION_CALENDAR_VIA_ORCH;
    let catalogCalls = 0;
    mock.method(globalThis, "fetch", async () => {
      catalogCalls += 1;
      return new Response("{}", { status: 200 });
    });
    const { getCalendarDay, productionCalendarViaOrchestratorEnabled } =
      await import("./calendar.client");
    assert.equal(productionCalendarViaOrchestratorEnabled(), false);
    await runWithSatelliteTenant({ organizationId: REQ_ORG }, async () => {
      const sat = await getCalendarDay("2026-01-03");
      assert.equal(sat?.dayType, "weekend");
    });
    assert.equal(catalogCalls, 0);
  });

  it("defaults off with DEDICATED bind — still fetches catalog when explicit org", async () => {
    delete process.env.ERA_PRODUCTION_CALENDAR_VIA_ORCH;
    const CAL_TOKEN = "calendar-test-service-16ch"; // secrets-scan:allow test fixture S2S token
    process.env.SATELLITE_EVENT_SERVICE_TOKEN = CAL_TOKEN;
    setRuntimeOrganizationId(DEDICATED_ORG);
    mock.method(globalThis, "fetch", async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (!url.includes("/calendar/")) {
        return new Response("{}", { status: 404 });
      }
      return new Response(
        JSON.stringify({
          country: "az",
          date: "2026-01-05",
          isWorking: true,
          dayType: "working",
        }),
        { status: 200 },
      );
    });
    const { getCalendarDay } = await import("./calendar.client");
    const day = await getCalendarDay("2026-01-05", "az", {
      organizationId: DEDICATED_ORG,
    });
    assert.equal(day?.dayType, "working");
  });
});