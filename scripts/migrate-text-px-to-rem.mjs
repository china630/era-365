#!/usr/bin/env node
/**
 * One-shot / maintenance codemod: Tailwind text-[Npx] -> text-[N/16 rem].
 *
 *   node scripts/migrate-text-px-to-rem.mjs
 *   node scripts/migrate-text-px-to-rem.mjs --dry-run
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dryRun = process.argv.includes("--dry-run");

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

const EXCLUDE_PATH_PARTS = [
  "/apps/era-fnb-desktop/",
  "/docs/",
  "/extensions/",
  "stay-print-html.ts",
  "/testdata/",
];

const TEXT_PX_RE = /text-\[(\d+(?:\.\d+)?)px\]/g;

function pxToRemClass(px) {
  const n = Number(px);
  if (!Number.isFinite(n) || n <= 0) return null;
  const rem = n / 16;
  const remStr =
    rem === Math.floor(rem) ? `${rem}rem` : rem.toFixed(4).replace(/\.?0+$/, "") + "rem";
  // Prefer tailwind named tokens when they match the 16px design baseline.
  const named = {
    12: "text-xs",
    13: "text-base",
    14: "text-sm",
    16: "text-base",
    18: "text-lg",
    20: "text-xl",
    24: "text-2xl",
  }[String(n)];
  if (named) return named;
  return `text-[${remStr}]`;
}

function shouldSkipFile(rel) {
  const norm = rel.replace(/\\/g, "/");
  if (!/\.(tsx|ts|jsx|js|mjs)$/.test(norm)) return true;
  if (norm.endsWith(".spec.ts") || norm.endsWith(".spec.tsx") || norm.endsWith(".test.ts")) {
    return true;
  }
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

let filesTouched = 0;
let replacements = 0;

for (const scanRoot of SCAN_ROOTS) {
  const abs = path.join(root, scanRoot);
  for (const file of walk(abs)) {
    const before = fs.readFileSync(file, "utf8");
    let local = 0;
    const after = before.replace(TEXT_PX_RE, (_match, px) => {
      local += 1;
      const cls = pxToRemClass(px);
      return cls ?? _match;
    });
    if (local > 0 && after !== before) {
      filesTouched += 1;
      replacements += local;
      if (!dryRun) fs.writeFileSync(file, after, "utf8");
    }
  }
}

console.log(
  dryRun ? "[dry-run] " : "",
  `migrate-text-px-to-rem: ${replacements} replacements in ${filesTouched} files`,
);