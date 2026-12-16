import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { verifyCoverageSplit } from "../verify-coverage-split.mjs";
import { listCoverageMarkdown } from "../lib/coverage-matrix.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

test("coverage row IDs match the pre-split snapshot", () => {
  const problems = verifyCoverageSplit(root);
  assert.deepEqual(problems, []);
});

test("each satellite coverage file exists and the index stays short", () => {
  for (const sat of [
    "clinic",
    "hotel",
    "fnb",
    "finance",
    "crm",
    "bank",
    "bank-core",
    "bank-dbo",
    "construction",
    "wholesale",
    "retail",
    "logistics",
    "auto-service",
    "orchestrator",
    "data-hub",
    "lab-connector",
    "platform",
    "shared",
  ]) {
    assert.ok(fs.existsSync(path.join(root, "docs", "coverage", `${sat}.md`)), sat);
  }
  const index = fs.statSync(path.join(root, "docs", "COVERAGE_MATRIX.md")).size;
  assert.ok(index < 8 * 1024, `index is ${index} bytes`);
  assert.ok(listCoverageMarkdown(root).length >= 18);
});
