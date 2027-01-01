#!/usr/bin/env node
/** Resolve relative markdown links under docs/adr and docs/archive (post-restructure).
 *  Do not scan applied prisma migration.sql trees (checksums are immutable on prod).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const roots = [path.join(root, "docs/adr"), path.join(root, "docs/archive")];
const errors = [];

function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p);
    else if (ent.name.endsWith(".md")) checkFile(p);
  }
}

function checkFile(abs) {
  const body = fs.readFileSync(abs, "utf8");
  const linkRe = /\[([^\]]*)\]\(([^)]+)\)/g;
  let m;
  while ((m = linkRe.exec(body))) {
    let href = m[2].split("#")[0].split("?")[0].trim();
    if (!href || href.startsWith("http") || href.startsWith("mailto:") || href.startsWith("/")) continue;
    if (href.startsWith("#")) continue;
    const target = path.resolve(path.dirname(abs), href);
    if (!fs.existsSync(target)) {
      errors.push(`${path.relative(root, abs)}: ${href}`);
    }
  }
}

for (const r of roots) {
  if (fs.existsSync(r)) walk(r);
}

if (errors.length) {
  console.error("Broken ADR/archive links:", errors.length);
  for (const e of errors) console.error(e);
  process.exit(1);
}
console.log("check-docs-adr-links: OK");