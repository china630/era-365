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
  return [...match[1].matchAll(/"(\/api\/[^"]+)"/g)].map((m) => m[1]);
}

function extractExemptPrefixes(source) {
  const match = source.match(/PIN_GUARD_EXEMPT_PREFIXES\s*=\s*\[([\s\S]*?)\]\s*as const/);
  assert.ok(match, "PIN_GUARD_EXEMPT_PREFIXES missing");
  return [...match[1].matchAll(/"(\/api\/[^"]+)"/g)].map((m) => m[1]);
}

function extractDocumentedExemptions(source) {
  const match = source.match(
    /PIN_OUTLET_GUARD_DOCUMENTED_EXEMPTIONS\s*=\s*\[([\s\S]*?)\]\s*as const/,
  );
  assert.ok(match, "PIN_OUTLET_GUARD_DOCUMENTED_EXEMPTIONS missing");
  const prefixes = [...match[1].matchAll(/prefix:\s*"(\/api\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(
    prefixes.every((p) => /reason:/.test(match[1].slice(match[1].indexOf(p)))),
    "each documented exemption must include a reason",
  );
  return prefixes;
}

const guardedPrefixes = extractGuardPrefixes(guardSrc);
const exemptPrefixes = extractExemptPrefixes(guardSrc);
const documentedPrefixes = extractDocumentedExemptions(guardSrc);

const INFRA_API_PREFIXES = [
  "/api/public/",
  "/api/internal/",
  "/api/platform/",
  "/api/pms/",
  "/api/settings/",
  "/api/payment-methods",
  "/api/locale",
  "/api/health",
];

test("enterFnbStaff applies central PIN outlet guard", () => {
  assert.match(bridge, /guardPinOutletDataForRequest/);
  assert.match(bridge, /session\.pin === true/);
});

test("PIN guard documents organization-wide delivery inbox exemption", () => {
  assert.ok(
    documentedPrefixes.some((p) => p.startsWith("/api/delivery-inbox")),
    "delivery-inbox must be a documented org-wide exemption",
  );
  assert.ok(
    !guardedPrefixes.some((p) => p.startsWith("/api/delivery-inbox")),
    "delivery-inbox must not be in OUTLET_DATA_PREFIXES",
  );
  assert.match(guardSrc, /queryParamFromRequest/);
});

const ROUTE_RE = /@(?:Get|Post|Put|Patch|Delete)\("([^"]+)"/g;

function normalizeApiPath(apiPath) {
  const normalized = `/${apiPath.split("?")[0]}`;
  return normalized;
}

function routeCoveredByGuardHandlers(apiPath) {
  const normalized = normalizeApiPath(apiPath);
  if (normalized.match(/^\/api\/tickets\/[^/]+/)) return true;
  if (normalized.match(/^\/api\/shifts\/[^/]+/) && !normalized.endsWith("/open")) return true;
  if (normalized.match(/^\/api\/reservations\/[^/]+\/open-ticket/)) return true;
  if (normalized.startsWith("/api/offline/replay")) return true;
  return guardedPrefixes.some((p) => normalized.startsWith(p));
}

function routeHasPinGuardDeclaration(apiPath) {
  const normalized = normalizeApiPath(apiPath);
  if (!normalized.startsWith("/api/")) return true;
  if (INFRA_API_PREFIXES.some((p) => normalized.startsWith(p))) return true;
  if (exemptPrefixes.some((p) => normalized.startsWith(p))) return true;
  if (documentedPrefixes.some((p) => normalized.startsWith(p))) return true;
  return routeCoveredByGuardHandlers(apiPath);
}

test("every enterFnbStaff api route is guarded or explicitly exempt", () => {
  const files = readdirSync(controllersDir).filter((f) => f.endsWith(".ts"));
  const uncovered = [];
  for (const file of files) {
    const src = readFileSync(join(controllersDir, file), "utf8");
    if (!src.includes("enterFnbStaff")) continue;
    let m;
    ROUTE_RE.lastIndex = 0;
    while ((m = ROUTE_RE.exec(src))) {
      const route = m[1];
      if (!routeHasPinGuardDeclaration(route)) {
        uncovered.push(`${file}: ${route}`);
      }
    }
  }
  assert.deepEqual(
    uncovered,
    [],
    `Add guard prefix, special handler, or PIN_OUTLET_GUARD_DOCUMENTED_EXEMPTIONS entry:\n${uncovered.join("\n")}`,
  );
});

test("round-6 hotel/fiscal routes are declared", () => {
  for (const prefix of [
    "/api/banquets",
    "/api/in-house",
    "/api/crm/guests",
    "/api/fiscal/devices",
  ]) {
    assert.ok(
      routeHasPinGuardDeclaration(prefix.slice(1)),
      `${prefix} must be guarded or documented exempt`,
    );
  }
});

test("sample controllers use enterFnbStaff (no duplicate deny helpers)", () => {
  const sample = ["tickets__id_pay.ts", "halls.ts", "menu.ts", "reports_x.ts", "catalog_snapshot.ts"];
  for (const name of sample) {
    const src = readFileSync(join(controllersDir, name), "utf8");
    assert.match(src, /enterFnbStaff/, `${name} must use enterFnbStaff`);
  }
});