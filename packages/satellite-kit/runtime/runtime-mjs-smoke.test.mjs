import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { fileURLToPath } from "node:url";

const runtimeDir = path.dirname(fileURLToPath(import.meta.url));
const kitRoot = path.join(runtimeDir, "..");
const dockerScriptsDir = path.join(kitRoot, "../../docker/scripts");

// Detect block comments where a glob like era-<star>/ closed the comment early.
const BLOCK_COMMENT_TRAP = /\/\*\*[^*\n]*\*\/[^*\n]*\*\//;

function findBlockCommentTraps(rootDir, rel) {
  const hits = [];
  if (!fs.existsSync(rootDir)) return hits;
  for (const ent of fs.readdirSync(rootDir, { withFileTypes: true })) {
    const full = path.join(rootDir, ent.name);
    const relPath = path.join(rel, ent.name);
    if (ent.isDirectory()) {
      hits.push(...findBlockCommentTraps(full, relPath));
      continue;
    }
    if (!/\.(mjs|js|ts)$/.test(ent.name)) continue;
    const text = fs.readFileSync(full, "utf8");
    for (const line of text.split("\n")) {
      if (BLOCK_COMMENT_TRAP.test(line)) {
        hits.push(`${relPath}: ${line.trim()}`);
      }
    }
  }
  return hits;
}

describe("satellite-kit runtime/*.mjs smoke", () => {
  const mjsFiles = fs
    .readdirSync(runtimeDir)
    .filter((name) => name.endsWith(".mjs") && !name.endsWith(".test.mjs"));

  it("has no broken block comments under runtime/ and docker/scripts/", () => {
    const traps = [
      ...findBlockCommentTraps(runtimeDir, "runtime"),
      ...findBlockCommentTraps(dockerScriptsDir, "docker/scripts"),
    ];
    assert.deepEqual(
      traps,
      [],
      "block comment contains premature close — use // for globs with star-slash",
    );
  });

  for (const file of mjsFiles) {
    it(`loads ${file} (node --check + dynamic import)`, async () => {
      const full = path.join(runtimeDir, file);
      execFileSync(process.execPath, ["--check", full], { stdio: "pipe" });
      const mod = await import(pathToFileURL(full).href);
      assert.equal(typeof mod.isSatelliteStaffAuthBffPath, "function");
      assert.equal(typeof mod.satelliteFrontOriginForPath, "function");
    });
  }
});