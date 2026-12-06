#!/usr/bin/env node
/**
 * Compare a git diff to an agent card scope.
 * node scripts/cloud/era-scope-check.mjs --card clinic [--base origin/dev] [--allow-shared]
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export function parseAgentScope(markdown) {
  const m = markdown.match(/<!--\s*agent-scope([\s\S]*?)-->/);
  if (!m) return null;
  const out = { owns: [], shared_read_only: [], allow_with_note: [] };
  let cur = null;
  for (const line of m[1].split(/\r?\n/)) {
    const h = line.match(/^([a-z_]+):\s*/);
    if (h && h[1] in out) {
      cur = h[1];
      continue;
    }
    const item = line.match(/^\s+-\s+(\S+)/);
    if (item && cur) out[cur].push(item[1]);
  }
  return out;
}

export function globMatch(pattern, file) {
  const norm = String(file).replace(/\\/g, "/");
  const pat = String(pattern).replace(/\\/g, "/");
  if (pat.endsWith("/**")) {
    const prefix = pat.slice(0, -3);
    return norm === prefix || norm.startsWith(`${prefix}/`);
  }
  const body = pat
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*/g, "\u0000")
    .replace(/\*/g, "[^/]*")
    .replace(/\u0000/g, ".*");
  return new RegExp(`^${body}$`).test(norm);
}

export function classify(scope, file) {
  const norm = file.replace(/\\/g, "/");
  if (scope.owns.some((p) => globMatch(p, norm))) return "owned";
  if (scope.allow_with_note.some((p) => globMatch(p, norm))) return "allow_with_note";
  if (scope.shared_read_only.some((p) => globMatch(p, norm))) return "shared_read_only";
  return "outside";
}

function git(cwd, args) {
  return execFileSync("git", args, { cwd, encoding: "utf8" });
}

export function changedFiles(cwd, base) {
  const names = new Set();
  try {
    for (const line of git(cwd, ["diff", "--name-only", `${base}...HEAD`]).split(/\r?\n/)) {
      if (line.trim()) names.add(line.trim().replace(/\\/g, "/"));
    }
  } catch {
    /* base missing */
  }
  const status = git(cwd, ["status", "--porcelain", "-uall"]);
  for (const line of status.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const pathPart = line.slice(3).trim().replace(/\\/g, "/");
    const file = pathPart.includes(" -> ") ? pathPart.split(" -> ").pop() : pathPart;
    if (file) names.add(file);
  }
  return [...names];
}

export function reportScope(scope, files, { allowShared = false } = {}) {
  const groups = { owned: [], shared_read_only: [], allow_with_note: [], outside: [] };
  for (const file of files) groups[classify(scope, file)].push(file);
  const violations = [...groups.outside, ...(allowShared ? [] : groups.shared_read_only)];
  return { groups, violations };
}

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  if (i === -1) return fallback;
  return process.argv[i + 1] ?? fallback;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const card = arg("--card", "");
  const base = arg("--base", "origin/dev");
  const allowShared = process.argv.includes("--allow-shared");
  const cardPath = path.join(root, "docs", "agent-cards", `${card}.md`);
  if (!card || !fs.existsSync(cardPath)) {
    console.error("usage: era-scope-check.mjs --card <id> [--base origin/dev] [--allow-shared]");
    process.exit(2);
  }
  const scope = parseAgentScope(fs.readFileSync(cardPath, "utf8"));
  const files = changedFiles(root, base);
  const { groups, violations } = reportScope(scope, files, { allowShared });
  for (const key of ["owned", "shared_read_only", "allow_with_note", "outside"]) {
    const label =
      key === "shared_read_only"
        ? `shared_read_only (${allowShared ? "allowed" : "VIOLATION unless --allow-shared"})`
        : key === "outside"
          ? "outside (VIOLATION)"
          : key;
    console.log(`## ${label}`);
    for (const f of groups[key]) console.log(`  ${f}`);
  }
  if (violations.length) {
    console.log("scope: VIOLATIONS");
    for (const f of violations) console.log(f);
    process.exit(1);
  }
  console.log("scope: OK");
}
