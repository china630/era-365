import test from "node:test";
import assert from "node:assert/strict";
import { resolveActivePolicyTimingMode, resolveEffectiveStockWriteOffTiming } from "./timing";

test("resolveEffectiveStockWriteOffTiming DEFAULT uses night audit when available", () => {
  assert.equal(
    resolveEffectiveStockWriteOffTiming({ timingMode: "DEFAULT", nightAuditAvailable: true }),
    "NIGHT_AUDIT",
  );
  assert.equal(
    resolveEffectiveStockWriteOffTiming({ timingMode: "DEFAULT", nightAuditAvailable: false }),
    "IMMEDIATE",
  );
});

test("resolveActivePolicyTimingMode applies pending from next business day", () => {
  const mode = resolveActivePolicyTimingMode(
    {
      timingMode: "NIGHT_AUDIT",
      pendingTimingMode: "IMMEDIATE",
      pendingEffectiveOn: "2020-01-01",
    },
    "2026-12-31",
  );
  assert.equal(mode, "IMMEDIATE");
});