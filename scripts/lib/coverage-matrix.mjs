/**
 * Per-satellite coverage files (docs/coverage/*.md).
 * docs/COVERAGE_MATRIX.md is the index only.
 */
import fs from "node:fs";
import path from "node:path";

const ID_RE = /^[A-Z][A-Z0-9]+(?:-[A-Z0-9]+)+$/;

export function coverageDir(root) {
  return path.join(root, "docs", "coverage");
}

/** Markdown parts that hold capability rows. Skips the changelog history. */
export function listCoverageMarkdown(root) {
  const dir = coverageDir(root);
  if (!fs.existsSync(dir)) return [];
  const out = [];
  const walk = (abs) => {
    for (const ent of fs.readdirSync(abs, { withFileTypes: true })) {
      const full = path.join(abs, ent.name);
      if (ent.isDirectory()) {
        if (ent.name === "changelog") continue;
        walk(full);
        continue;
      }
      if (ent.name.endsWith(".md")) out.push(full);
    }
  };
  walk(dir);
  return out.sort();
}

export function readCoverageMatrix(root) {
  return listCoverageMarkdown(root)
    .map((file) => fs.readFileSync(file, "utf8"))
    .join("\n");
}

export function rowIdFromLine(line) {
  if (!line.startsWith("|")) return null;
  const id = (line.split("|")[1] || "").trim();
  return ID_RE.test(id) ? id : null;
}

/** Multiset of capability row IDs (first column). */
export function countCoverageRowIds(text) {
  const counts = new Map();
  for (const line of String(text).split(/\r?\n/)) {
    const id = rowIdFromLine(line);
    if (!id) continue;
    counts.set(id, (counts.get(id) || 0) + 1);
  }
  return counts;
}

export function loadCoverageIdSnapshot(root) {
  const file = path.join(coverageDir(root), "ROW_IDS.txt");
  const counts = new Map();
  if (!fs.existsSync(file)) return counts;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [id, n] = line.split("\t");
    counts.set(id, Number(n));
  }
  return counts;
}

export function diffCoverageIds(expected, actual) {
  const problems = [];
  for (const [id, n] of expected) {
    if ((actual.get(id) || 0) !== n) {
      problems.push(`${id}: snapshot ${n}, files ${actual.get(id) || 0}`);
    }
  }
  for (const [id, n] of actual) {
    if (!expected.has(id)) problems.push(`${id}: unexpected ×${n}`);
  }
  return problems.sort();
}

/** App id for the readiness report. null when the row is cross-cutting. */
export function appFromCoverageId(id) {
  if (id.startsWith("FC-DH") || id.startsWith("DH-")) return "era-data-hub";
  if (id.startsWith("CLI") || id.startsWith("CL-")) return "era-clinic";
  if (id.startsWith("HOT") || id.startsWith("HT-")) return "era-hotel-pms";
  if (id.startsWith("FNB") || id.startsWith("FB-")) return "era-fnb-pos";
  if (id.startsWith("RET")) return "era-retail-pos";
  if (id.startsWith("FIN") || id.startsWith("FC-")) return "era-finance-core";
  if (id.startsWith("BK-")) return "era-bank-core";
  if (id.startsWith("BANK-DBO") || id.startsWith("BANK-ASAN") || id.startsWith("BANK-OB")) return "era-bank-dbo";
  if (id.startsWith("BANK") || id.startsWith("BNK")) return "era-bank";
  if (id.startsWith("ORCH") || id.startsWith("CP-")) return "era-orchestrator";
  if (id.startsWith("CRM")) return "era-crm";
  if (id.startsWith("LG-") || id.startsWith("LOG")) return "era-logistics";
  if (id.startsWith("CN-")) return "era-construction";
  if (id.startsWith("WS-")) return "era-wholesale";
  if (id.startsWith("AS-")) return "era-auto-service";
  return null;
}
