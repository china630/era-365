import { writeFileSync } from "node:fs";
import path from "node:path";
import { bakuDateKey, bakuHourMinute } from "@/lib/baku-day";
import { scanProcedureSlots } from "@/lib/procedure-slot-scan";
import { buildPlacementParityScenarios } from "../__tests__/fixtures/placement-parity-scenarios";

function signature(result: ReturnType<typeof scanProcedureSlots>) {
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

const expected: Record<string, ReturnType<typeof signature>> = {};
for (const scenario of buildPlacementParityScenarios()) {
  expected[scenario.id] = signature(scanProcedureSlots(scenario.input));
}

const outPath = path.join(__dirname, "../__tests__/fixtures/placement-scan-parity.expected.json");
writeFileSync(outPath, `${JSON.stringify(expected, null, 2)}\n`);
console.log(`Wrote ${Object.keys(expected).length} scenarios to ${outPath}`);