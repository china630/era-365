#!/usr/bin/env node
/**
 * Nest request-scoped tenant guard (ADR unified-auth-and-sessions §1.1).
 *
 * Scans industry satellites with a Nest edge:
 * - nest controller trees (native, generated, and other handler files under nest/)
 * - nest/bridge.ts must not swallow session errors and re-run handlers without tenant
 *
 * Enrollment: scripts/nest-request-tenant/<satellite-dir>.json with `"enforce": true`.
 * Satellites without config (or enforce false) are scanned in report-only mode.
 *
 * Usage:
 *   node scripts/check-nest-request-tenant.mjs
 *   node scripts/check-nest-request-tenant.mjs --json
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const configDir = path.join(root, "scripts", "nest-request-tenant");
const jsonOut = process.argv.includes("--json");

/** Industry satellites that mount Nest (same set as staff-session guard, minus finance). */
export const NEST_SATELLITE_DIRS = [
  "era-hotel-pms",
  "era-clinic",
  "era-fnb-pos",
  "era-retail-pos",
  "era-crm",
  "era-auto-service",
  "era-construction",
  "era-wholesale",
  "era-logistics",
  "era-bank",
  "era-bank-dbo",
];

const TENANT_WRAPPER_RE =
  /runWith\w*Tenant\s*\(|runInSatelliteTenant\s*\(|runWithSatelliteTenant\s*\(|enterSatelliteTenant\s*\(|enterRequestTenant\s*\(|runWithStaffTenantIfPresent\s*\(|enter\w*Staff\s*\(|runCronForEachTenant\s*\(/;
const PRISMA_RE = /\bprisma\s*\./;
const PROCESS_BIND_RE =
  /satelliteOrganizationId\s*\(|resolveProcessOrganizationId\s*\(|getProcessOrganizationBind\s*\(/;
const LAZY_PRISMA_CALLBACK_RE =
  /runWithSatelliteTenant\s*\([^)]+\)\s*,\s*\(\)\s*=>\s*(?!async)/;
const BRIDGE_SWALLOW_RE = /catch\s*\{[^}]*return\s+fn\s*\(\)/s;

const BIND_RE =
  /enterRequestTenant\s*\(|enterSatelliteTenant\s*\(|runWithSatelliteTenant\s*\(|runCronForEachTenant\s*\(|getSatelliteSession\s*\(|readSatelliteStaffSession\s*\(/;

/**
 * @param {string} relFromRepo e.g. era-fnb-pos/nest/native/controllers/x.ts
 */
export function isNestHandlerPath(relFromRepo) {
  const slash = relFromRepo.replace(/\\/g, "/");
  const nestIdx = slash.indexOf("/nest/");
  if (nestIdx < 0) return false;
  const afterNest = slash.slice(nestIdx + "/nest/".length);
  if (afterNest === "bridge.ts") return false;
  if (/\.(spec|test)\.ts$/.test(afterNest)) return false;
  if (/\.module\.ts$/.test(afterNest)) return false;
  if (afterNest.startsWith("generated/")) return true;
  if (afterNest.includes("/controllers/")) return true;
  if (/controller/i.test(path.basename(afterNest))) return true;
  return false;
}

export function readAllowlistLines(allowlistPath) {
  if (!allowlistPath || !fs.existsSync(allowlistPath)) return new Set();
  return new Set(
    fs
      .readFileSync(allowlistPath, "utf8")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#")),
  );
}

export function loadSatelliteConfig(satelliteDir) {
  const configPath = path.join(configDir, `${satelliteDir}.json`);
  if (!fs.existsSync(configPath)) {
    return { enforce: false, configPath: null, allowlistPath: null, backgroundJobs: [] };
  }
  const raw = JSON.parse(fs.readFileSync(configPath, "utf8"));
  const enforce = raw.enforce === true;
  let allowlistPath = null;
  if (raw.allowlist) {
    allowlistPath = path.isAbsolute(raw.allowlist)
      ? raw.allowlist
      : path.join(configDir, raw.allowlist);
  }
  const backgroundJobs = Array.isArray(raw.backgroundJobs) ? raw.backgroundJobs : [];
  return { enforce, allowlistPath, backgroundJobs, configPath };
}

function listTsFiles(dir, out) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const ent of entries) {
    if (ent.name.startsWith(".") || ent.name === "node_modules") continue;
    const abs = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      listTsFiles(abs, out);
      continue;
    }
    if (ent.name.endsWith(".ts")) out.push(abs);
  }
}

function walkBridgeRoutes(appApiDir, out) {
  let entries;
  try {
    entries = fs.readdirSync(appApiDir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const ent of entries) {
    if (ent.name.startsWith(".") || ent.name === "node_modules" || ent.name === ".next") continue;
    const abs = path.join(appApiDir, ent.name);
    if (ent.isDirectory()) {
      walkBridgeRoutes(abs, out);
      continue;
    }
    if (ent.name === "route.ts" || ent.name === "route.tsx") out.push(abs);
  }
}

function bridgeRouteUnbound(text) {
  const prismaAt = text.search(PRISMA_RE);
  if (prismaAt < 0) return false;
  const bindAt = text.search(BIND_RE);
  return bindAt < 0 || bindAt > prismaAt;
}

export function scanSatellite(satelliteDir, opts = {}) {
  const repoRoot = opts.root ?? root;
  const satRoot = path.join(repoRoot, satelliteDir);
  const config = opts.config ?? loadSatelliteConfig(satelliteDir);
  const allowlist = readAllowlistLines(config.allowlistPath);

  /** @type {string[]} */
  const errors = [];
  const counts = {
    bridgeSwallow: 0,
    processBindInHandler: 0,
    prismaWithoutWrapper: 0,
    lazyTenantCallback: 0,
    backgroundJob: 0,
    bridgeRouteUnbound: 0,
  };

  const bridgePath = path.join(satRoot, "nest", "bridge.ts");
  if (fs.existsSync(bridgePath)) {
    const bridgeText = fs.readFileSync(bridgePath, "utf8");
    if (BRIDGE_SWALLOW_RE.test(bridgeText)) {
      counts.bridgeSwallow += 1;
      errors.push(
        `${satelliteDir}/nest/bridge.ts: bridge must not catch session errors and run handler without tenant`,
      );
    }
  }

  const nestRoot = path.join(satRoot, "nest");
  const handlerFiles = [];
  listTsFiles(nestRoot, handlerFiles);
  for (const abs of handlerFiles) {
    const rel = path.relative(repoRoot, abs).replace(/\\/g, "/");
    if (!isNestHandlerPath(rel)) continue;
    const text = fs.readFileSync(abs, "utf8");
    if (PROCESS_BIND_RE.test(text)) {
      counts.processBindInHandler += 1;
      errors.push(`${rel}: must not read process organization bind inside request handlers`);
    }
    if (!PRISMA_RE.test(text)) continue;
    if (allowlist.has(rel)) continue;
    if (!TENANT_WRAPPER_RE.test(text)) {
      counts.prismaWithoutWrapper += 1;
      errors.push(
        `${rel}: uses prisma without an explicit tenant wrapper (or add to satellite allowlist)`,
      );
    }
    if (LAZY_PRISMA_CALLBACK_RE.test(text)) {
      counts.lazyTenantCallback += 1;
      errors.push(`${rel}: runWithSatelliteTenant must use async () => await prisma… (lazy PrismaPromise)`);
    }
  }

  for (const jobRel of config.backgroundJobs) {
    const abs = path.join(satRoot, jobRel);
    if (!fs.existsSync(abs)) continue;
    const rel = path.relative(repoRoot, abs).replace(/\\/g, "/");
    const text = fs.readFileSync(abs, "utf8");
    if (PRISMA_RE.test(text) && LAZY_PRISMA_CALLBACK_RE.test(text)) {
      counts.backgroundJob += 1;
      errors.push(`${rel}: runWithSatelliteTenant must use async () => await prisma…`);
    }
    if (PRISMA_RE.test(text) && !TENANT_WRAPPER_RE.test(text) && !text.includes("runCronForEachTenant")) {
      counts.backgroundJob += 1;
      errors.push(`${rel}: background job Prisma must use runWithSatelliteTenant / runCronForEachTenant`);
    }
  }

  const integrationDir = path.join(satRoot, "app", "api", "integration");
  const internalDir = path.join(satRoot, "app", "api", "internal");
  const bridgeRoutes = [];
  walkBridgeRoutes(integrationDir, bridgeRoutes);
  walkBridgeRoutes(internalDir, bridgeRoutes);
  for (const abs of bridgeRoutes) {
    const text = fs.readFileSync(abs, "utf8");
    if (bridgeRouteUnbound(text)) {
      counts.bridgeRouteUnbound += 1;
      const rel = path.relative(repoRoot, abs).replace(/\\/g, "/");
      errors.push(`${rel}: bridge route queries Prisma before enterRequestTenant (or equivalent bind)`);
    }
  }

  const total =
    counts.bridgeSwallow +
    counts.processBindInHandler +
    counts.prismaWithoutWrapper +
    counts.lazyTenantCallback +
    counts.backgroundJob +
    counts.bridgeRouteUnbound;

  return {
    satelliteDir,
    enforce: config.enforce,
    errors,
    counts,
    total,
  };
}

export function runCheck(opts = {}) {
  const repoRoot = opts.root ?? root;
  const satellites = opts.satellites ?? NEST_SATELLITE_DIRS;
  const results = satellites.map((dir) => scanSatellite(dir, { root: repoRoot }));

  /** @type {string[]} */
  const enforcedFailures = [];
  for (const r of results) {
    if (r.enforce && r.errors.length > 0) {
      enforcedFailures.push(...r.errors.map((e) => `  - ${e}`));
    }
  }

  return { results, enforcedFailures, ok: enforcedFailures.length === 0 };
}

function printHumanReport({ results, enforcedFailures, ok }) {
  console.log("check-nest-request-tenant — per-satellite violation counts (report-only satellites do not fail CI):\n");
  for (const r of results) {
    const mode = r.enforce ? "enforce" : "report-only";
    const c = r.counts;
    console.log(
      `  ${r.satelliteDir} [${mode}]: total=${r.total} (bridgeSwallow=${c.bridgeSwallow}, processBind=${c.processBindInHandler}, prisma=${c.prismaWithoutWrapper}, lazyCallback=${c.lazyTenantCallback}, jobs=${c.backgroundJob}, nextBridgeRoutes=${c.bridgeRouteUnbound})`,
    );
  }
  if (enforcedFailures.length > 0) {
    console.error("\ncheck-nest-request-tenant FAILED (enforced satellites):\n" + enforcedFailures.join("\n"));
    return 1;
  }
  console.log("\ncheck-nest-request-tenant OK");
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outcome = runCheck();
  if (jsonOut) {
    console.log(JSON.stringify(outcome, null, 2));
    process.exit(outcome.ok ? 0 : 1);
  }
  process.exit(printHumanReport(outcome));
}