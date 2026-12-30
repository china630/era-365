import { describe, it, beforeEach, afterEach, mock } from "node:test";
import assert from "node:assert/strict";

describe("production calendar orchestrator gate", () => {
  afterEach(() => {
    mock.reset();
    delete process.env.ERA_PRODUCTION_CALENDAR_VIA_ORCH;
  });

  it("defaults off — no platform catalog fetch, weekend fallback only", async () => {
    delete process.env.ERA_PRODUCTION_CALENDAR_VIA_ORCH;
    let catalogCalls = 0;
    mock.method(globalThis, "fetch", async () => {
      catalogCalls += 1;
      return new Response("{}", { status: 200 });
    });
    const { getCalendarDay, productionCalendarViaOrchestratorEnabled } =
      await import("./calendar.client");
    assert.equal(productionCalendarViaOrchestratorEnabled(), false);
    const sat = await getCalendarDay("2026-01-03");
    assert.equal(sat?.dayType, "weekend");
    assert.equal(catalogCalls, 0);
  });
});