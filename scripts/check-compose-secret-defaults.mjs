#!/usr/bin/env node
/**
 * Fail if a compose file gives a secret env a public default or another secret.
 * Empty ${KEY:-} is allowed only for optional keys. ${KEY:?KEY is required} is the
 * production form. Never prints default values.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const SECRET_KEY_RE =
  /(SECRET|PASSWORD|PASSPHRASE|TOKEN|API_KEY|PRIVATE_KEY|ENCRYPTION_KEY|HASH_KEY|BLIND_INDEX_KEY|PEPPER)/i;

/** Optional secrets that stay empty when unset. They must not carry a public value. */
export const OPTIONAL_EMPTY_SECRETS = new Set([
  "PAYMENT_WEBHOOK_SECRET",
  "REDIS_PASSWORD",
  "PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD",
  "BANK_OTP_API_KEY",
  "DATA_HUB_DEV_API_KEYS",
  "SENTRY_AUTH_TOKEN",
  "ORCHESTRATOR_INTERNAL_SERVICE_TOKEN",
  "MDM_INTERNAL_SERVICE_TOKEN",
  "SATELLITE_BRIDGE_SECRET",
  "PII_ENCRYPTION_KEY",
  "PII_BLIND_INDEX_KEY",
  "AUDIT_HASH_SECRET",
  "PAYROLL_EXPORT_SIGN_SECRET",
  "BANK_DBO_OTP_PEPPER",
  "FINANCE_INTERNAL_SERVICE_TOKEN",
  "ERA_SECRETS_MASTER_KEY_FILE",
]);

/**
 * @param {string} text
 * @returns {{ line: number, key: string, kind: "default" | "nested" | "empty-required" }[]}
 */
export function scanComposeSecretDefaults(text) {
  /** @type {{ line: number, key: string, kind: "default" | "nested" | "empty-required" }[]} */
  const hits = [];
  const lines = text.split(/\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.includes("secrets-scan:allow")) continue;
    const exprs = topLevelInterpolations(line);
    for (const inner of exprs) {
      const parsed = parseDefault(inner);
      if (!parsed) continue;
      if (!SECRET_KEY_RE.test(parsed.name)) continue;
      if (parsed.nested) {
        hits.push({ line: i + 1, key: parsed.name, kind: "nested" });
        continue;
      }
      if (parsed.value === "") {
        if (!OPTIONAL_EMPTY_SECRETS.has(parsed.name)) {
          hits.push({ line: i + 1, key: parsed.name, kind: "empty-required" });
        }
        continue;
      }
      hits.push({ line: i + 1, key: parsed.name, kind: "default" });
    }
  }
  return hits;
}

/**
 * @param {string} line
 * @returns {string[]}
 */
function topLevelInterpolations(line) {
  /** @type {string[]} */
  const out = [];
  for (let i = 0; i < line.length; i++) {
    if (line[i] !== "$" || line[i + 1] !== "{") continue;
    let depth = 1;
    let j = i + 2;
    for (; j < line.length && depth > 0; j++) {
      if (line[j] === "{") depth += 1;
      else if (line[j] === "}") depth -= 1;
    }
    out.push(line.slice(i + 2, j - 1));
    i = j - 1;
  }
  return out;
}

/**
 * @param {string} inner
 * @returns {{ name: string, value: string, nested: boolean } | null}
 */
function parseDefault(inner) {
  const m = /^([A-Za-z_][A-Za-z0-9_]*):-([\s\S]*)$/.exec(inner);
  if (!m) return null;
  return { name: m[1], value: m[2], nested: m[2].includes("${") };
}

/**
 * Rewrite secret defaults to ${KEY:?KEY is required}. Optional keys lose public values.
 * @param {string} text
 */
export function requireComposeSecrets(text) {
  return text
    .split("\n")
    .map((line) => rewriteLine(line))
    .join("\n");
}

/**
 * @param {string} line
 */
function rewriteLine(line) {
  let out = "";
  for (let i = 0; i < line.length; i++) {
    if (line[i] !== "$" || line[i + 1] !== "{") {
      out += line[i];
      continue;
    }
    let depth = 1;
    let j = i + 2;
    for (; j < line.length && depth > 0; j++) {
      if (line[j] === "{") depth += 1;
      else if (line[j] === "}") depth -= 1;
    }
    const inner = line.slice(i + 2, j - 1);
    const parsed = parseDefault(inner);
    if (!parsed || !SECRET_KEY_RE.test(parsed.name)) {
      out += "${" + rewriteLine(inner) + "}";
    } else if (OPTIONAL_EMPTY_SECRETS.has(parsed.name)) {
      out += `\${${parsed.name}:-}`;
    } else {
      out += `\${${parsed.name}:?${parsed.name} is required}`;
    }
    i = j - 1;
  }
  return out;
}

function composeFiles(root) {
  /** @type {string[]} */
  const found = [];
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.name === "node_modules" || ent.name === ".git" || ent.name === "dist") continue;
      const abs = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(abs);
      else if (/^docker-compose.*\.ya?ml$/i.test(ent.name)) found.push(abs);
    }
  };
  walk(root);
  return found;
}

function main() {
  const apply = process.argv.includes("--apply");
  let failed = 0;
  for (const abs of composeFiles(ROOT)) {
    const rel = path.relative(ROOT, abs).replace(/\\/g, "/");
    const before = fs.readFileSync(abs, "utf8");
    if (apply) {
      const next = requireComposeSecrets(before);
      if (next !== before) fs.writeFileSync(abs, next);
    }
    const text = fs.readFileSync(abs, "utf8");
    const hits = scanComposeSecretDefaults(text);
    for (const line of text.split("\n")) {
      const lit = /^\s*([A-Z0-9_]+):\s*(.*)$/.exec(line);
      if (!lit || !SECRET_KEY_RE.test(lit[1])) continue;
      const value = lit[2].trim();
      if (!value || value.startsWith("${") || value === '""' || value === "''") continue;
      failed += 1;
      console.error(`${rel} KEY=${lit[1]} kind=literal`);
    }
    for (const hit of hits) {
      failed += 1;
      console.error(`${rel}:${hit.line} KEY=${hit.key} kind=${hit.kind}`);
    }
  }
  if (failed) {
    console.error(`compose secret defaults: ${failed}`);
    process.exit(1);
  }
  console.log("compose secret defaults: 0");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
