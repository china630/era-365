#!/usr/bin/env node
/**
 * One-shot scrubber: replace non-placeholder secret values in tracked
 * env-example files with CHANGE_ME_* placeholders + generate comments.
 *
 * Never logs secret values — only file paths, key names, and counts.
 */
import path from "node:path";
import {
  ROOT,
  listEnvExampleFiles,
  scrubEnvExampleFile,
} from "./env-example-placeholders.mjs";

function main() {
  const files = listEnvExampleFiles(ROOT);
  let totalKeys = 0;
  /** @type {{ file: string, count: number, keys: string[] }[]} */
  const report = [];

  for (const rel of files) {
    const abs = path.join(ROOT, rel);
    const { replacedKeys, changed } = scrubEnvExampleFile(abs);
    if (!changed && replacedKeys.length === 0) continue;
    const norm = rel.replace(/\\/g, "/");
    report.push({ file: norm, count: replacedKeys.length, keys: replacedKeys });
    totalKeys += replacedKeys.length;
  }

  console.log(`scrubbed_files=${report.length} replaced_keys=${totalKeys}`);
  for (const row of report) {
    console.log(`${row.file}\treplaced=${row.count}\tkeys=${row.keys.join(",")}`);
  }
}

main();
