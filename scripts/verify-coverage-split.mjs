#!/usr/bin/env node
/**
 * The set of coverage row IDs in docs/coverage matches docs/coverage/ROW_IDS.txt
 * (captured from the monolithic matrix before the split).
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  countCoverageRowIds,
  diffCoverageIds,
  loadCoverageIdSnapshot,
  readCoverageMatrix,
} from "./lib/coverage-matrix.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function verifyCoverageSplit(repoRoot) {
  const expected = loadCoverageIdSnapshot(repoRoot);
  if (expected.size === 0) return ["missing docs/coverage/ROW_IDS.txt"];
  const actual = countCoverageRowIds(readCoverageMatrix(repoRoot));
  return diffCoverageIds(expected, actual);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const problems = verifyCoverageSplit(root);
  if (problems.length) {
    console.error(`FAIL coverage row IDs: ${problems.length}`);
    for (const line of problems.slice(0, 30)) console.error(`  ${line}`);
    process.exit(1);
  }
  const n = loadCoverageIdSnapshot(root).size;
  console.log(`PASS coverage row IDs (${n} distinct, counts match docs/coverage/ROW_IDS.txt)`);
}
