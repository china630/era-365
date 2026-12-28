/**
 * Run: node --test scripts/__tests__/lint-no-text-px.spec.mjs
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const lintScript = path.join(root, "scripts/lint-no-text-px.mjs");

describe("lint-no-text-px.mjs", () => {
  it("passes on the current tree", () => {
    const r = spawnSync(process.execPath, [lintScript], { cwd: root, encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr || r.stdout);
    assert.match(r.stdout, /PASS/);
  });
});