import fs from "fs";
import path from "path";
import {
  API_ROUTE_RULES,
  HANDLER_GATE_EXCEPTIONS,
  PUBLIC_API_ROUTES,
  apiRoutePermissions,
} from "@/lib/auth/api-route-permissions";
import {
  AUTH_ONLY_PAGES,
  PAGE_ROUTE_RULES,
  isPublicStaffPage,
  routePermissions,
} from "@/lib/auth/page-route-permissions";
import { matchRoutePattern, matchesAnyRoute } from "@/lib/auth/route-match";

const ROOT = path.join(__dirname, "..");
const APP = path.join(ROOT, "app");

function walk(dir: string, fileName: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, fileName, out);
    else if (entry.name === fileName) out.push(full);
  }
  return out;
}

/** `app/a/[id]/b/page.tsx` → `/a/x1/b`; route groups drop out. */
function samplePath(file: string, base: string): string {
  const rel = path.relative(base, path.dirname(file)).split(path.sep).filter(Boolean);
  const segs = rel
    .filter((s) => !(s.startsWith("(") && s.endsWith(")")))
    .map((s) => (s.startsWith("[") ? "x1" : s));
  return `/${segs.join("/")}`;
}

const pageFiles = walk(APP, "page.tsx").filter(
  (f) => !path.relative(APP, f).split(path.sep).includes("api"),
);
const pagePaths = pageFiles.map((f) => samplePath(f, APP));
const NEST_GEN = path.join(ROOT, "nest", "generated");

// Nest handlers replaced app/api route modules. Sample paths match :param to x1.
function collectHttpPaths(file: string, out: Set<string>) {
  const src = fs.readFileSync(file, "utf8");
  for (const m of src.matchAll(/http\.(?:get|post|put|patch|delete)\("([^"]+)"/g)) {
    out.add(m[1].replace(/:([A-Za-z0-9_]+)/g, "x1"));
  }
  for (const m of src.matchAll(/mount\(\s*http\s*,\s*"(?:get|post|put|patch|delete)"\s*,\s*"([^"]+)"/g)) {
    out.add(m[1].replace(/:([A-Za-z0-9_]+)/g, "x1"));
  }
}

function nestApiPaths(): string[] {
  const out = new Set<string>();
  for (const name of fs.readdirSync(NEST_GEN)) {
    if (name.endsWith(".ts")) collectHttpPaths(path.join(NEST_GEN, name), out);
  }
  const kitRoutes = path.join(ROOT, "nest", "kit-routes.ts");
  if (fs.existsSync(kitRoutes)) {
    collectHttpPaths(kitRoutes, out);
    if (fs.readFileSync(kitRoutes, "utf8").includes("registerExpressSupportBff")) out.add("/api/support/x1");
  }
  return [...out];
}

const apiPaths = nestApiPaths();

describe("page inventory", () => {
  it.each(pagePaths)("%s is public, session-only, or mapped to a grant", (p) => {
    expect(isPublicStaffPage(p) || routePermissions(p) !== null).toBe(true);
  });

  it("every page rule and session-only page matches a real page", () => {
    for (const [pattern] of PAGE_ROUTE_RULES) {
      expect({ pattern, hit: pagePaths.some((p) => matchRoutePattern(pattern, p)) }).toEqual({
        pattern,
        hit: true,
      });
    }
    for (const pattern of AUTH_ONLY_PAGES) {
      expect({ pattern, hit: pagePaths.some((p) => matchRoutePattern(pattern, p)) }).toEqual({
        pattern,
        hit: true,
      });
    }
  });
});

describe("API inventory", () => {
  it.each(apiPaths)("%s is public, a declared handler exception, session-only, or mapped to a grant", (p) => {
    expect(
      matchesAnyRoute(PUBLIC_API_ROUTES, p) ||
        matchesAnyRoute(HANDLER_GATE_EXCEPTIONS, p) ||
        apiRoutePermissions(p) !== null,
    ).toBe(true);
  });

  it("every API rule and handler exception matches a real route", () => {
    for (const pattern of [...API_ROUTE_RULES.map(([p]) => p), ...HANDLER_GATE_EXCEPTIONS]) {
      expect({ pattern, hit: apiPaths.some((p) => matchRoutePattern(pattern, p)) }).toEqual({
        pattern,
        hit: true,
      });
    }
  });

  it("every staff route handler goes through getSatelliteSession (or an import helper) unless it is a declared exception", () => {
    const missing: string[] = [];
    for (const name of fs.readdirSync(NEST_GEN)) {
      if (!name.endsWith(".ts")) continue;
      const file = path.join(NEST_GEN, name);
      const src = fs.readFileSync(file, "utf8");
      const routes = [...src.matchAll(/http\.(?:get|post|put|patch|delete)\("([^"]+)"/g)].map((m) =>
        m[1].replace(/:([A-Za-z0-9_]+)/g, "x1"),
      );
      const gated = routes.filter(
        (p) => !matchesAnyRoute(PUBLIC_API_ROUTES, p) && !matchesAnyRoute(HANDLER_GATE_EXCEPTIONS, p),
      );
      if (gated.length === 0) continue;
      if (!/getSatelliteSession\(|assert\w*ImportAccess\(|enter\w*Staff\(/.test(src)) {
        missing.push(...gated);
      }
    }
    expect(missing).toEqual([]);
  });

  it("middleware public API prefixes are declared in PUBLIC_API_ROUTES", () => {
    const src = fs.readFileSync(path.join(ROOT, "middleware.ts"), "utf8");
    const block = /publicApiPrefixes:\s*\[([\s\S]*?)\]/.exec(src)?.[1] ?? "";
    const prefixes = [...block.matchAll(/"([^"]+)"/g)].map((m) => m[1]!);
    for (const prefix of prefixes) {
      expect(matchesAnyRoute(PUBLIC_API_ROUTES, prefix)).toBe(true);
    }
  });
});
