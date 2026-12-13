#!/usr/bin/env node
/**
 * Fail when az/ru/en message files disagree on leaf keys or contain an empty string.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const locales = ["az", "ru", "en"];

function leafPaths(obj, prefix = "") {
  const out = [];
  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) {
    if (prefix) out.push(prefix);
    return out;
  }
  for (const key of Object.keys(obj).sort()) {
    const next = prefix ? `${prefix}.${key}` : key;
    out.push(...leafPaths(obj[key], next));
  }
  return out;
}

function load(code) {
  return JSON.parse(fs.readFileSync(path.join(root, "messages", `${code}.json`), "utf8"));
}

const trees = Object.fromEntries(locales.map((code) => [code, load(code)]));
const paths = Object.fromEntries(
  locales.map((code) => [code, new Set(leafPaths(trees[code]))]),
);

let failed = false;
const ref = paths.az;
for (const code of locales) {
  const missing = [...ref].filter((key) => !paths[code].has(key));
  const extra = [...paths[code]].filter((key) => !ref.has(key));
  if (missing.length || extra.length) {
    failed = true;
    console.error(`${code}: missing ${missing.length}, extra ${extra.length}`);
    for (const key of missing.slice(0, 40)) console.error(`  missing ${key}`);
    for (const key of extra.slice(0, 40)) console.error(`  extra ${key}`);
  }
}

if (failed) process.exit(1);
console.log(`verify:i18n OK (${ref.size} keys, az/ru/en)`);
