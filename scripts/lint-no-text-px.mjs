#!/usr/bin/env node
/**
 * Forbid Tailwind arbitrary text-[Npx] — typography must scale via rem root.
 *
 *   node scripts/lint-no-text-px.mjs
 *   node scripts/lint-no-text-px.mjs --json
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const jsonOut = process.argv.includes("--json");

const SCAN_ROOTS = [
  "packages/satellite-kit/src",
  "era-finance-core/apps/web",
  "era-orchestrator/apps/web",
  "era-orchestrator/apps/platform-web",
  ...fs
    .readdirSync(root)
    .filter((n) => n.startsWith("era-") && fs.statSync(path.join(root, n)).isDirectory())
    .flatMap((n) => [`${n}/src`, `${n}/app`]),
  "apps/era-lab-connector/frontend/src",
];

const EXCLUDE_DIR = new Set([
  "node_modules",
  ".next",
  "dist",
  "coverage",
  "generated",
  "__tests__",
  "__fixtures__",
]);

const EXCLUDE_PATH_PARTS = ["/apps/era-fnb-desktop/", "/docs/", "/extensions/", "stay-print-html.ts"];

const TEXT_PX_RE = /text-\[\d+(?:\.\d+)?px\]/;

function shouldSkipFile(rel) {
  const norm = rel.replace(/\\/g, "/");
  if (!/\.(tsx|ts|jsx|js|mjs)$/.test(norm)) return true;
  return EXCLUDE_PATH_PARTS.some((p) => norm.includes(p));
}

function isExcludedDir(rel) {
  const norm = rel.replace(/\\/g, "/");
  return EXCLUDE_PATH_PARTS.some((p) => norm.includes(p));
}

function walk(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  const dirRel = path.relative(root, dir);
  if (isExcludedDir(dirRel)) return acc;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const rel = path.relative(root, full);
    const st = fs.statSync(full);
    if (st.isDirectory()) {
      if (!EXCLUDE_DIR.has(name)) walk(full, acc);
    } else if (!shouldSkipFile(rel)) {
      acc.push(full);
    }
  }
  return acc;
}

const violations = [];

for (const scanRoot of SCAN_ROOTS) {
  const abs = path.join(root, scanRoot);
  for (const file of walk(abs)) {
    const rel = path.relative(root, file).replace(/\\/g, "/");
    const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (TEXT_PX_RE.test(lines[i])) {
        violations.push({
          file: rel,
          line: i + 1,
          snippet: lines[i].trim().slice(0, 140),
        });
      }
    }
  }
}

if (jsonOut) {
  console.log(JSON.stringify({ ok: violations.length === 0, violations }, null, 2));
} else if (violations.length) {
  console.error(`lint-no-text-px: ${violations.length} violation(s)\n`);
  for (const v of violations.slice(0, 40)) {
    console.error(`  ${v.file}:${v.line}  ${v.snippet}`);
  }
  if (violations.length > 40) {
    console.error(`  … and ${violations.length - 40} more`);
  }
  process.exit(1);
} else {
  console.log("lint-no-text-px: PASS (0 text-[Npx])");
}