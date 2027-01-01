#!/usr/bin/env node
/** Scan docs/ for relative markdown links that do not resolve. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const docsRoot = path.join(root, "docs");
const errors = [];

function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === "node_modules" || ent.name === ".git") continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name === "migrations" && p.includes(`${path.sep}prisma${path.sep}`)) continue;
      walk(p);
    } else if (ent.name.endsWith(".md")) checkFile(p);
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

walk(docsRoot);
if (errors.length) {
  console.error("Broken docs links:", errors.length);
  for (const e of errors.slice(0, 80)) console.error(e);
  if (errors.length > 80) console.error("…");
  process.exit(1);
}
console.log("check-docs-markdown-links: OK");