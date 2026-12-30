#!/usr/bin/env node
/**
 * F&B Nest (reference SHARED tenant discipline).
 *
 * - No swallowing session errors in bridge (catch { return fn() }).
 * - No process-bind reads in request handlers (nest/native/controllers).
 * - Prisma in controllers must sit behind explicit tenant wrappers (or allowlist).
 * - runWithSatelliteTenant callbacks that touch Prisma must be async and awaited.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fnbRoot = path.join(root, "era-fnb-pos");
const controllersDir = path.join(fnbRoot, "nest", "native", "controllers");
const bridgePath = path.join(fnbRoot, "nest", "bridge.ts");
const jobsDir = path.join(fnbRoot, "src", "lib");
const allowlistPath = path.join(root, "scripts", "fnb-nest-public-tenant-allowlist.txt");

const TENANT_WRAPPER_RE =
  /runWithStaffTenantIfPresent\s*\(|runWithFnbTenant\s*\(|runInSatelliteTenant\s*\(|runWithSatelliteTenant\s*\(|enterSatelliteTenant\s*\(|enterFnbStaff\s*\(|enterRequestTenant\s*\(/;
const PRISMA_RE = /\bprisma\s*\./;
const PROCESS_BIND_RE =
  /satelliteOrganizationId\s*\(|resolveProcessOrganizationId\s*\(|getProcessOrganizationBind\s*\(/;
const LAZY_PRISMA_CALLBACK_RE =
  /runWithSatelliteTenant\s*\([^)]+\)\s*,\s*\(\)\s*=>\s*(?!async)/;

function readAllowlist() {
  if (!fs.existsSync(allowlistPath)) return new Set();
  return new Set(
    fs
      .readFileSync(allowlistPath, "utf8")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#")),
  );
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

const errors = [];
const allowlist = readAllowlist();

const bridge = fs.readFileSync(bridgePath, "utf8");
if (/catch\s*\{[^}]*return\s+fn\s*\(\)/s.test(bridge)) {
  errors.push(`${path.relative(root, bridgePath)}: bridge must not catch session errors and run handler without tenant`);
}

const controllerFiles = [];
listTsFiles(controllersDir, controllerFiles);
for (const abs of controllerFiles) {
  const rel = path.relative(root, abs).replace(/\\/g, "/");
  const text = fs.readFileSync(abs, "utf8");
  if (PROCESS_BIND_RE.test(text)) {
    errors.push(`${rel}: must not read process organization bind inside request handlers`);
  }
  if (!PRISMA_RE.test(text)) continue;
  if (allowlist.has(rel)) continue;
  if (!TENANT_WRAPPER_RE.test(text)) {
    errors.push(`${rel}: uses prisma without an explicit tenant wrapper (or add to ${path.basename(allowlistPath)})`);
  }
  if (LAZY_PRISMA_CALLBACK_RE.test(text)) {
    errors.push(`${rel}: runWithSatelliteTenant must use async () => await prisma… (lazy PrismaPromise)`);
  }
}

const jobCandidates = [
  path.join(jobsDir, "fiscal-sale-queue.service.ts"),
  path.join(jobsDir, "public-outlet.service.ts"),
  path.join(jobsDir, "kafe-org-bootstrap.ts"),
];
for (const abs of jobCandidates) {
  if (!fs.existsSync(abs)) continue;
  const rel = path.relative(root, abs).replace(/\\/g, "/");
  const text = fs.readFileSync(abs, "utf8");
  if (PRISMA_RE.test(text) && LAZY_PRISMA_CALLBACK_RE.test(text)) {
    errors.push(`${rel}: runWithSatelliteTenant must use async () => await prisma…`);
  }
  if (PRISMA_RE.test(text) && !TENANT_WRAPPER_RE.test(text) && !text.includes("runCronForEachTenant")) {
    errors.push(`${rel}: background job Prisma must use runWithSatelliteTenant / runCronForEachTenant`);
  }
}

if (errors.length > 0) {
  console.error("check-fnb-nest-request-tenant FAILED:\n" + errors.map((e) => `  - ${e}`).join("\n"));
  process.exit(1);
}
console.log("check-fnb-nest-request-tenant OK");