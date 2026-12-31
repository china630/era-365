import assert from "node:assert/strict";
import test from "node:test";
import {
  changedPathsBetween,
  isPrismaGenerateNoisePath,
  isProductCodePath,
  needsReportFormatNudge,
  shouldNudgeForChangedPaths,
} from "../../.cursor/hooks/stop-closeout.mjs";

test("isPrismaGenerateNoisePath matches database generated runtime and wasm", () => {
  assert.equal(
    isPrismaGenerateNoisePath("era-orchestrator/packages/database/generated/client/runtime/client.d.ts"),
    true,
  );
  assert.equal(
    isPrismaGenerateNoisePath("era-orchestrator/packages/database/generated/client/query_compiler_fast_bg.wasm"),
    true,
  );
  assert.equal(isPrismaGenerateNoisePath("era-fnb-pos/nest/generated/foo.ts"), false);
  assert.equal(isPrismaGenerateNoisePath("era-fnb-pos/src/foo.ts"), false);
});

test("shouldNudgeForChangedPaths ignores prisma noise and tooling-only paths", () => {
  assert.equal(
    shouldNudgeForChangedPaths([
      "era-orchestrator/packages/database/generated/client/runtime/client.d.ts",
    ]),
    false,
  );
  assert.equal(shouldNudgeForChangedPaths([".github/workflows/ci.yml"]), false);
  assert.equal(shouldNudgeForChangedPaths(["era-fnb-pos/src/order.ts"]), true);
  assert.equal(shouldNudgeForChangedPaths(["docs/coverage/fnb.md"]), true);
});

test("isProductCodePath excludes prisma noise but keeps nest generated", () => {
  assert.equal(isProductCodePath("era-fnb-pos/nest/generated/routes.ts"), true);
  assert.equal(
    isProductCodePath("packages/satellite-kit/src/auth.ts"),
    true,
  );
  assert.equal(
    isProductCodePath("era-data-hub/packages/database/generated/client/index.js"),
    false,
  );
});

test("changedPathsBetween lists digest deltas", () => {
  const before = {
    entries: [
      ["era-fnb-pos/a.ts", "1"],
      ["era-fnb-pos/b.ts", "2"],
    ],
  };
  const after = {
    entries: [
      ["era-fnb-pos/a.ts", "9"],
      ["era-fnb-pos/b.ts", "2"],
    ],
  };
  assert.deepEqual(changedPathsBetween(before, after), ["era-fnb-pos/a.ts"]);
});

test("needsReportFormatNudge only when product touched", () => {
  const full = ["Summary", "Files", "Gates", "UI evidence", "Not verified", "Docs updated"]
    .map((h) => `## ${h}\nok`)
    .join("\n");
  assert.equal(needsReportFormatNudge(false, "finished"), false);
  assert.equal(needsReportFormatNudge(true, full), false);
  assert.equal(needsReportFormatNudge(true, "finished"), true);
});