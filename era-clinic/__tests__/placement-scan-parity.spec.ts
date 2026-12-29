import { bakuDateKey, bakuHourMinute } from "@/lib/baku-day";
import { scanProcedureSlots } from "@/lib/procedure-slot-scan";
import { buildPlacementParityScenarios } from "./fixtures/placement-parity-scenarios";
import expected from "./fixtures/placement-scan-parity.expected.json";

function placementSignature(result: ReturnType<typeof scanProcedureSlots>) {
  return {
    planned: result.planned.map((p) => ({
      code: p.procedureCode,
      ymd: bakuDateKey(p.slotStart),
      hm: `${String(bakuHourMinute(p.slotStart).hour).padStart(2, "0")}:${String(bakuHourMinute(p.slotStart).minute).padStart(2, "0")}`,
      staffId: p.staffId ?? null,
      resourceId: p.resourceId ?? null,
    })),
    failures: result.failures.map((f) => ({
      code: f.procedureCode,
      reason: f.reason,
      ymd: f.ymd ?? null,
    })),
  };
}

describe("scanProcedureSlots placement parity (master signatures)", () => {
  const scenarios = buildPlacementParityScenarios();
  const ids = new Set(scenarios.map((s) => s.id));

  it("has a master expected row for every generated scenario", () => {
    for (const scenario of scenarios) {
      expect((expected as Record<string, unknown>)[scenario.id]).toBeDefined();
    }
    expect(scenarios.length).toBeGreaterThanOrEqual(140);
  });

  for (const scenario of scenarios) {
    it(scenario.id, () => {
      const result = scanProcedureSlots(scenario.input);
      expect(result.failures.every((f) => f.reason !== "outside_hours")).toBe(true);
      const sig = placementSignature(result);
      expect(sig).toEqual((expected as Record<string, typeof sig>)[scenario.id]);
    });
  }

  it("expected fixture covers all scenario ids", () => {
    for (const key of Object.keys(expected)) {
      expect(ids.has(key)).toBe(true);
    }
  });
});