import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const root = join(import.meta.dirname, "..", "..");
const bridge = readFileSync(join(root, "era-fnb-pos/nest/bridge.ts"), "utf8");
const guardSrc = readFileSync(join(root, "era-fnb-pos/src/lib/pin-outlet-data-guard.ts"), "utf8");
const controllersDir = join(root, "era-fnb-pos/nest/native/controllers");

function extractGuardPrefixes(source) {
  const match = source.match(/OUTLET_DATA_PREFIXES\s*=\s*\[([\s\S]*?)\]\s*as const/);
  assert.ok(match, "OUTLET_DATA_PREFIXES missing");
  const paths = [...match[1].matchAll(/"(\/api\/[^"]+)"/g)].map((m) => m[1]);
  return paths;
}

function extractExemptPrefixes(source) {
  const match = source.match(/PIN_GUARD_EXEMPT_PREFIXES\s*=\s*\[([\s\S]*?)\]\s*as const/);
  assert.ok(match, "PIN_GUARD_EXEMPT_PREFIXES missing");
  return [...match[1].matchAll(/"(\/api\/[^"]+)"/g)].map((m) => m[1]);
}

const guardedPrefixes = extractGuardPrefixes(guardSrc);
const exemptPrefixes = extractExemptPrefixes(guardSrc);

const MUST_GUARD_API_PREFIXES = [
  "/api/sales",
  "/api/catalog/",
  "/api/print-jobs",
  "/api/delivery-inbox",
  "/api/offline/",
  "/api/reports/",
];

test("enterFnbStaff applies central PIN outlet guard", () => {
  assert.match(bridge, /guardPinOutletDataForRequest/);
  assert.match(bridge, /session\.pin === true/);
});

test("PIN guard lists required outlet-data prefixes (round 5)", () => {
  for (const prefix of MUST_GUARD_API_PREFIXES) {
    assert.ok(
      guardedPrefixes.some((p) => p === prefix || p.startsWith(prefix) || prefix.startsWith(p)),
      `guard missing prefix for ${prefix}`,
    );
  }
  assert.match(guardSrc, /queryParamFromRequest/);
});

const ROUTE_RE = /@(?:Get|Post|Put|Patch|Delete)\("([^"]+)"/g;

function routeNeedsPinOutletGuard(apiPath) {
  if (!apiPath.startsWith("api/")) return false;
  const normalized = `/${apiPath.split("?")[0]}`;
  if (exemptPrefixes.some((p) => normalized.startsWith(p))) return false;
  if (normalized.startsWith("/api/public/")) return false;
  if (normalized.startsWith("/api/internal/")) return false;
  if (normalized.startsWith("/api/platform/")) return false;
  if (normalized.startsWith("/api/pms/")) return false;
  if (normalized.startsWith("/api/settings/")) return false;
  if (normalized.startsWith("/api/payment-methods")) return false;
  if (normalized.startsWith("/api/locale")) return false;
  if (normalized.startsWith("/api/health")) return false;
  const floorData =
    normalized.startsWith("/api/tickets") ||
    normalized.startsWith("/api/tables") ||
    normalized.startsWith("/api/menu") ||
    normalized.startsWith("/api/halls") ||
    normalized.startsWith("/api/kds") ||
    normalized.startsWith("/api/shifts") ||
    normalized.startsWith("/api/reports/") ||
    normalized.startsWith("/api/dashboard/") ||
    normalized.startsWith("/api/stream/outlet/") ||
    normalized.startsWith("/api/sales") ||
    normalized.startsWith("/api/catalog/") ||
    normalized.startsWith("/api/print-jobs") ||
    normalized.startsWith("/api/delivery-inbox") ||
    normalized.startsWith("/api/offline/") ||
    normalized.startsWith("/api/reservations");
  return floorData;
}

function routeCoveredByGuard(apiPath) {
  const normalized = `/${apiPath.split("?")[0]}`;
  if (normalized.match(/^\/api\/tickets\/[^/]+/)) return true;
  if (normalized.match(/^\/api\/shifts\/[^/]+/) && !normalized.endsWith("/open")) return true;
  if (normalized.match(/^\/api\/reservations\/[^/]+\/open-ticket/)) return true;
  return guardedPrefixes.some((p) => normalized.startsWith(p));
}

test("outlet-scoped Nest routes are covered by central PIN guard prefixes", () => {
  const files = readdirSync(controllersDir).filter((f) => f.endsWith(".ts"));
  const uncovered = [];
  for (const file of files) {
    const src = readFileSync(join(controllersDir, file), "utf8");
    if (!src.includes("enterFnbStaff")) continue;
    let m;
    ROUTE_RE.lastIndex = 0;
    while ((m = ROUTE_RE.exec(src))) {
      const route = m[1];
      if (!routeNeedsPinOutletGuard(route)) continue;
      if (!routeCoveredByGuard(route)) {
        uncovered.push(`${file}: ${route}`);
      }
    }
  }
  assert.deepEqual(
    uncovered,
    [],
    `Add prefix to pin-outlet-data-guard or exempt with reason:\n${uncovered.join("\n")}`,
  );
});

test("sample controllers use enterFnbStaff (no duplicate deny helpers)", () => {
  const sample = ["tickets__id_pay.ts", "halls.ts", "menu.ts", "reports_x.ts", "catalog_snapshot.ts"];
  for (const name of sample) {
    const src = readFileSync(join(controllersDir, name), "utf8");
    assert.match(src, /enterFnbStaff/, `${name} must use enterFnbStaff`);
  }
});