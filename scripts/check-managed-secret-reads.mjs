#!/usr/bin/env node
/**
 * Cutover guards. Never prints secret values.
 *
 * 1. A service in the merged prod compose that reads a catalog key must receive
 *    ERA_SECRETS_MASTER_KEY and ORCHESTRATOR_DB. DATABASE_URL is already how
 *    those services reach Postgres; the store rewrites the database name.
 * 2. Non-test code must not read a catalog key from process.env outside the
 *    secrets store (packages/satellite-kit/src/secrets/read.ts) and the seed.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MANAGED_SECRET_NAMES } from "./lib/managed-secrets-seed.mjs";
import { scanRepoTopLevelSecretCalls } from "./lib/top-level-secret-calls.mjs";

export { scanRepoTopLevelSecretCalls, topLevelSecretCalls } from "./lib/top-level-secret-calls.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const SERVICE_ROOTS = {
  orchestrator: ["era-orchestrator"],
  "data-hub": ["era-data-hub"],
  "finance-core": ["era-finance-core"],
  "finance-web": ["era-finance-core/apps/web"],
  "hotel-pms": ["era-hotel-pms"],
  "fnb-pos": ["era-fnb-pos"],
  clinic: ["era-clinic"],
  "retail-pos": ["era-retail-pos"],
  logistics: ["era-logistics"],
  construction: ["era-construction"],
  crm: ["era-crm"],
  "auto-service": ["era-auto-service"],
  wholesale: ["era-wholesale"],
  "bank-core": ["era-bank-core"],
  bank: ["era-bank"],
  "bank-dbo": ["era-bank-dbo"],
};

const STORE_READ_ALLOW = new Set([
  "packages/satellite-kit/src/secrets/read.ts",
  "scripts/seed-managed-secrets.mjs",
  "scripts/lib/managed-secrets-seed.mjs",
]);

const SKIP_DIR = new Set([
  "node_modules",
  "dist",
  "generated",
  ".next",
  "coverage",
  "graphify-out",
  "docker-data",
  ".git",
]);

const CODE_EXT = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs"]);

/** Startup files that must load the encrypted store before catalog checks. */
export const CUTOVER_BOOT_FILES = {
  orchestrator: ["era-orchestrator/apps/api/src/main.ts"],
  "data-hub": ["era-data-hub/apps/api/src/main.ts"],
  "finance-core": ["era-finance-core/apps/api/src/main.ts"],
  "hotel-pms": ["era-hotel-pms/instrumentation-node.ts", "era-hotel-pms/nest/main.ts"],
  "fnb-pos": ["era-fnb-pos/instrumentation.ts", "era-fnb-pos/nest/main.ts"],
  clinic: ["era-clinic/instrumentation-node.ts", "era-clinic/nest/main.ts"],
  "retail-pos": ["era-retail-pos/instrumentation.ts", "era-retail-pos/nest/main.ts"],
  logistics: ["era-logistics/instrumentation.ts", "era-logistics/nest/main.ts"],
  construction: ["era-construction/instrumentation.ts", "era-construction/nest/main.ts"],
  crm: ["era-crm/instrumentation.ts", "era-crm/nest/main.ts"],
  "auto-service": ["era-auto-service/instrumentation.ts", "era-auto-service/nest/main.ts"],
  wholesale: ["era-wholesale/instrumentation.ts", "era-wholesale/nest/main.ts"],
  "bank-core": ["era-bank-core/apps/api/src/main.ts"],
  bank: ["era-bank/instrumentation.ts", "era-bank/nest/main.ts"],
  "bank-dbo": ["era-bank-dbo/instrumentation.ts", "era-bank-dbo/nest/main.ts"],
};

/**
 * @param {string} text
 */
export function bootCallOrderOk(text) {
  const boot = text.indexOf("bootManagedSecrets");
  if (boot < 0) return false;
  const satellite = text.indexOf("onSatelliteBoot");
  if (satellite >= 0 && boot > satellite) return false;
  const factory = text.indexOf("NestFactory.create");
  if (factory >= 0 && boot > factory) return false;
  return true;
}

/**
 * @param {string} root
 * @returns {string[]}
 */
export function missingBootCalls(root) {
  /** @type {string[]} */
  const gaps = [];
  const coreRel = "packages/satellite-kit/src/tenancy/organization-bind-core.ts";
  const coreAbs = path.join(root, coreRel);
  if (!fs.existsSync(coreAbs)) {
    gaps.push(`${coreRel} missing`);
  } else {
    const coreText = fs.readFileSync(coreAbs, "utf8");
    if (coreText.includes("new Function")) gaps.push(`${coreRel} uses new Function`);
    if (!coreText.includes("bootManagedSecrets")) {
      gaps.push(`${coreRel} does not call bootManagedSecrets`);
    }
    if (!coreText.includes("createRequire")) {
      gaps.push(`${coreRel} does not load the store with createRequire`);
    }
  }
  for (const [service, files] of Object.entries(CUTOVER_BOOT_FILES)) {
    for (const rel of files) {
      const abs = path.join(root, rel);
      if (!fs.existsSync(abs)) {
        gaps.push(`${service} missing boot file ${rel}`);
        continue;
      }
      if (!bootCallOrderOk(fs.readFileSync(abs, "utf8"))) {
        gaps.push(
          `${service} ${rel} must call bootManagedSecrets before onSatelliteBoot and NestFactory.create`,
        );
      }
    }
  }
  return gaps;
}

const IMPORT_READS = [
  "@era/satellite-kit/auth/middleware-edge",
  "@era/satellite-kit/secrets/store",
  "@era/satellite-kit/secrets/read",
  "@era/satellite-kit/secrets",
];

/**
 * @param {string} rel posix path
 */
export function isSkippedSource(rel) {
  const norm = rel.replace(/\\/g, "/");
  if (STORE_READ_ALLOW.has(norm)) return true;
  if (norm.split("/").some((part) => SKIP_DIR.has(part))) return true;
  if (norm.includes("/__tests__/") || norm.includes("/test/")) return true;
  const base = path.posix.basename(norm);
  if (/\.(test|spec)\.[cm]?[jt]sx?$/.test(base)) return true;
  return false;
}

/**
 * @param {string} line
 * @returns {string[]} catalog names read from process.env on this line
 */
export function catalogEnvReadsOnLine(line) {
  if (line.includes("managed-secrets-env:allow")) return [];
  if (/^\s*\/\//.test(line) || /^\s*\*/.test(line)) return [];
  /** @type {string[]} */
  const hits = [];
  for (const name of MANAGED_SECRET_NAMES) {
    const re = new RegExp(
      `process\\.env(?:\\?\\.)?\\.${name}(?![A-Za-z0-9_])|process\\.env(?:\\?\\.)?\\[\\s*['"]${name}['"]\\]`,
      "g",
    );
    let match;
    while ((match = re.exec(line))) {
      const after = line.slice(match.index + match[0].length);
      if (/^\s*=[^=]/.test(after)) continue;
      if (/delete\s+process\.env/.test(line)) continue;
      hits.push(name);
    }
  }
  return hits;
}

/**
 * @param {string} text
 * @param {string} rel
 * @returns {{ file: string, line: number, name: string }[]}
 */
export function scanTextForEnvReads(text, rel) {
  if (isSkippedSource(rel)) return [];
  /** @type {{ file: string, line: number, name: string }[]} */
  const hits = [];
  const lines = text.split(/\n/);
  for (let i = 0; i < lines.length; i++) {
    for (const name of catalogEnvReadsOnLine(lines[i])) {
      hits.push({ file: rel, line: i + 1, name });
    }
  }
  return hits;
}

/**
 * @param {string} text
 */
export function fileReadsCatalog(text) {
  if (text.includes("@era/satellite-kit/secrets")) return true;
  if (
    text.includes("@era/satellite-kit/auth/middleware-edge") &&
    /createSatelliteStaffMiddleware|verifySatelliteSession/.test(text)
  ) {
    return true;
  }
  for (const name of MANAGED_SECRET_NAMES) {
    if (new RegExp(`process\\.env(?:\\?\\.)?\\.${name}(?![A-Za-z0-9_])`).test(text)) return true;
    const quoted = text.includes(`"${name}"`) || text.includes(`'${name}'`);
    if (
      quoted &&
      /getSecret|cachedSecret|secretMatches|acceptedSecretValues|readManagedEnvSecret|config\.get/.test(text)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * @param {string} root
 * @param {string[]} relDirs
 */
export function serviceReadsCatalog(root, relDirs) {
  for (const rel of relDirs) {
    const abs = path.join(root, rel);
    if (!fs.existsSync(abs)) continue;
    if (walkReads(abs, root)) return true;
  }
  return false;
}

/**
 * @param {string} dir
 * @param {string} root
 */
function walkReads(dir, root) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIR.has(ent.name)) continue;
    const abs = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (walkReads(abs, root)) return true;
      continue;
    }
    const ext = path.extname(ent.name);
    if (!CODE_EXT.has(ext)) continue;
    const rel = path.relative(root, abs).replace(/\\/g, "/");
    if (isSkippedSource(rel)) continue;
    const text = fs.readFileSync(abs, "utf8");
    if (fileReadsCatalog(text)) return true;
  }
  return false;
}

/**
 * @param {string} root
 * @returns {{ file: string, line: number, name: string }[]}
 */
export function scanRepoEnvReads(root) {
  /** @type {{ file: string, line: number, name: string }[]} */
  const hits = [];
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (SKIP_DIR.has(ent.name)) continue;
      const abs = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(abs);
        continue;
      }
      const ext = path.extname(ent.name);
      if (!CODE_EXT.has(ext)) continue;
      const rel = path.relative(root, abs).replace(/\\/g, "/");
      if (isSkippedSource(rel)) continue;
      hits.push(...scanTextForEnvReads(fs.readFileSync(abs, "utf8"), rel));
    }
  };
  walk(root);
  return hits;
}

/**
 * @param {string} composeText
 * @param {string} service
 */
export function serviceBlockHas(composeText, service, key) {
  const lines = composeText.split(/\n/);
  let inService = false;
  let indent = 0;
  for (const line of lines) {
    const head = new RegExp(`^  ${service}:\\s*$`);
    if (head.test(line)) {
      inService = true;
      indent = 2;
      continue;
    }
    if (!inService) continue;
    if (/^  [a-z0-9-]+:\s*$/.test(line)) break;
    if (line.includes(`${key}:`)) return true;
  }
  return indent === 2 && false;
}

/**
 * @param {Record<string, { environment?: Record<string, string> | string[] }>} services
 * @param {string[]} readers
 * @returns {string[]} "service missing KEY"
 */
export function missingStoreEnv(services, readers) {
  /** @type {string[]} */
  const missing = [];
  for (const name of readers) {
    const env = services[name]?.environment;
    const keys = envKeys(env);
    if (!keys.has("ERA_SECRETS_MASTER_KEY")) missing.push(`${name} missing ERA_SECRETS_MASTER_KEY`);
    if (!keys.has("ORCHESTRATOR_DB")) missing.push(`${name} missing ORCHESTRATOR_DB`);
  }
  return missing;
}

/**
 * @param {Record<string, string> | string[] | undefined} env
 */
function envKeys(env) {
  const keys = new Set();
  if (!env) return keys;
  if (Array.isArray(env)) {
    for (const item of env) {
      const eq = item.indexOf("=");
      if (eq > 0) keys.add(item.slice(0, eq));
    }
    return keys;
  }
  for (const key of Object.keys(env)) keys.add(key);
  return keys;
}

function readersInRepo(root) {
  /** @type {string[]} */
  const readers = [];
  for (const [service, dirs] of Object.entries(SERVICE_ROOTS)) {
    if (serviceReadsCatalog(root, dirs)) readers.push(service);
  }
  return readers;
}

function mergedComposeServices() {
  const placeholder = "compose-config-placeholder";
  const env = {
    ...process.env,
    POSTGRES_PASSWORD: placeholder,
    ERA_SSO_SHARED_SECRET: placeholder,
    ERA_SECRETS_MASTER_KEY: placeholder,
    IMAGE_TAG: "local",
    GHCR_IMAGE_PREFIX: "example.invalid/era",
  };
  const stdout = execFileSync(
    "docker",
    [
      "compose",
      "-f",
      "docker-compose.yml",
      "-f",
      "docker-compose.prod.yml",
      "config",
      "--format",
      "json",
    ],
    { cwd: ROOT, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
  const parsed = JSON.parse(stdout);
  return parsed.services ?? {};
}

function staticComposeGaps(root, readers) {
  const base = fs.readFileSync(path.join(root, "docker-compose.yml"), "utf8");
  /** @type {string[]} */
  const missing = [];
  for (const service of readers) {
    if (!serviceBlockHas(base, service, "ERA_SECRETS_MASTER_KEY")) {
      missing.push(`${service} missing ERA_SECRETS_MASTER_KEY`);
    }
    if (!serviceBlockHas(base, service, "ORCHESTRATOR_DB")) {
      missing.push(`${service} missing ORCHESTRATOR_DB`);
    }
  }
  return missing;
}

function main() {
  const readers = readersInRepo(ROOT);
  let gaps = [];
  let composeMode = "docker-compose-config";
  try {
    gaps = missingStoreEnv(mergedComposeServices(), readers);
  } catch {
    composeMode = "static-compose-yaml";
    gaps = staticComposeGaps(ROOT, readers);
  }
  const envHits = scanRepoEnvReads(ROOT);
  let failed = 0;
  if (gaps.length) {
    failed = 1;
    console.error(`managed-secret-reads: merged prod compose (${composeMode})`);
    for (const gap of gaps) console.error(`  ${gap}`);
  } else {
    console.log(`managed-secret-reads: compose ${composeMode} ok (${readers.length} readers)`);
  }
  if (envHits.length) {
    failed = 1;
    console.error("managed-secret-reads: process.env catalog reads outside the store");
    for (const hit of envHits) console.error(`  ${hit.file}:${hit.line} ${hit.name}`);
  } else {
    console.log("managed-secret-reads: no process.env catalog reads outside the store");
  }
  const bootGaps = missingBootCalls(ROOT);
  const topLevel = scanRepoTopLevelSecretCalls(ROOT);
  if (bootGaps.length) {
    failed = 1;
    console.error("managed-secret-reads: boot does not load the store");
    for (const gap of bootGaps) console.error(`  ${gap}`);
  } else {
    console.log(
      `managed-secret-reads: boot calls ok (${Object.keys(CUTOVER_BOOT_FILES).length} services)`,
    );
  }
  if (topLevel.length) {
    failed = 1;
    console.error("managed-secret-reads: getSecret/cachedSecret outside a function");
    for (const hit of topLevel) console.error(`  ${hit.file}:${hit.line} ${hit.name}`);
  } else {
    console.log("managed-secret-reads: no top-level secret reads");
  }
  if (failed) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
