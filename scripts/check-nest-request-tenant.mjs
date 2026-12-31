#!/usr/bin/env node
/**
 * Nest request-scoped tenant guard (ADR unified-auth-and-sessions §1.1).
 *
 * - Every Nest route handler must run under a strict tenant wrapper or be allowlisted.
 * - Post-staff-login flows must enter tenant explicitly (not runWithStaffTenantIfPresent alone).
 * - nest/bridge.ts must not swallow session errors.
 * - Background *worker* files under src/ are discovered automatically (config can exclude).
 *
 * Enrollment: scripts/nest-request-tenant/<satellite>.json with "enforce": true (all industry Nest satellites).
 * Next bridge routes: scripts/check-bridge-tenant-bind.mjs (always enforced).
 * PR15: kit `applySatelliteSingleOrganizationTenantMiddleware` on DEDICATED/ONPREM; no Prisma process-bind fallback.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const configDir = path.join(root, "scripts", "nest-request-tenant");
const jsonOut = process.argv.includes("--json");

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

export const DEFAULT_STRICT_TENANT_CALLEES = [
  "runInSatelliteTenant",
  "runWithSatelliteTenant",
  "enterSatelliteTenant",
  "runWithFnbTenant",
  "runWithHotelTenant",
  "runWithClinicTenant",
  "runWithCrmTenant",
  "runWithRetailTenant",
  "runWithBankTenant",
  "runWithAutoTenant",
  "runWithConstructionTenant",
  "runWithWholesaleTenant",
  "runWithLogisticsTenant",
  "withHotelTenant",
  "runWithBoundClinicSession",
  "enterRequestTenant",
  "enterSatelliteTenant",
  "handleSatelliteStaffLogoutRequest",
  "runFnbTerminalBindAfterAuth",
  "assertFnbImportAccess",
  "bootstrapKafeOwner",
  "syncCommercialOutletsBatch",
  "upsertCommercialOutletInFnb",
  "runCronForEachTenant",
  "this.withDevice",
  "withDevice",
];

const PROCESS_BIND_RE =
  /satelliteOrganizationId\s*\(|resolveProcessOrganizationId\s*\(|getProcessOrganizationBind\s*\(/;
const LAZY_PRISMA_CALLBACK_RE =
  /runWithSatelliteTenant\s*\([^)]+\)\s*,\s*\(\)\s*=>\s*(?!async)/;
const BRIDGE_SWALLOW_RE = /catch\s*\{[^}]*return\s+fn\s*\(\)/s;
const PRISMA_RE = /\bprisma\s*\./;
const WORKER_FILE_RE = /\.worker\.ts$/i;

/**
 * @param {string[]} extraNames
 */
export function buildStrictTenantCalleeRe(extraNames = []) {
  const names = [...new Set([...DEFAULT_STRICT_TENANT_CALLEES, ...extraNames])];
  const escaped = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const withParen = escaped.filter((n) => !n.includes("."));
  const dotted = escaped.filter((n) => n.includes("."));
  const parts = [];
  if (withParen.length) parts.push(`\\b(?:${withParen.join("|")})\\s*\\(`);
  if (dotted.length) parts.push(`(?:${dotted.join("|")})\\s*\\(`);
  return new RegExp(parts.join("|"));
}

export function readAllowlistEntries(allowlistPath) {
  const files = new Set();
  const handlers = new Set();
  if (!allowlistPath || !fs.existsSync(allowlistPath)) return { files, handlers };
  for (const line of fs.readFileSync(allowlistPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    if (trimmed.includes("#")) {
      const idx = trimmed.lastIndexOf("#");
      const file = trimmed.slice(0, idx);
      const handler = trimmed.slice(idx + 1);
      if (file && handler && !handler.includes("/")) {
        handlers.add(`${file}#${handler}`);
        continue;
      }
    }
    files.add(trimmed);
  }
  return { files, handlers };
}

export function loadSatelliteConfig(satelliteDir) {
  const configPath = path.join(configDir, `${satelliteDir}.json`);
  if (!fs.existsSync(configPath)) {
    return {
      enforce: false,
      configPath: null,
      allowlistPath: null,
      strictTenantWrappers: [],
      backgroundJobExclude: new Set(),
      backgroundJobs: [],
    };
  }
  const raw = JSON.parse(fs.readFileSync(configPath, "utf8"));
  const enforce = raw.enforce === true;
  let allowlistPath = null;
  if (raw.allowlist) {
    allowlistPath = path.isAbsolute(raw.allowlist)
      ? raw.allowlist
      : path.join(configDir, raw.allowlist);
  }
  const strictTenantWrappers = Array.isArray(raw.strictTenantWrappers) ? raw.strictTenantWrappers : [];
  const backgroundJobExclude = new Set(
    Array.isArray(raw.backgroundJobExclude) ? raw.backgroundJobExclude : [],
  );
  const backgroundJobs = Array.isArray(raw.backgroundJobs) ? raw.backgroundJobs : [];
  const trustedKitSendHandlers = new Set(
    Array.isArray(raw.trustedKitSendHandlers) ? raw.trustedKitSendHandlers : [],
  );
  const trustedHandlers = new Set(Array.isArray(raw.trustedHandlers) ? raw.trustedHandlers : []);
  const desktopMutateHelper =
    raw.desktopMutateHelper && typeof raw.desktopMutateHelper === "object" ? raw.desktopMutateHelper : null;
  return {
    enforce,
    allowlistPath,
    strictTenantWrappers,
    backgroundJobExclude,
    backgroundJobs,
    trustedKitSendHandlers,
    trustedHandlers,
    desktopMutateHelper,
    configPath,
  };
}

/** @returns {boolean} */
export function isNestScanFile(relFromRepo, text) {
  const slash = relFromRepo.replace(/\\/g, "/");
  if (!slash.includes("/nest/")) return false;
  if (slash.endsWith("/nest/bridge.ts")) return false;
  if (/\.(spec|test)\.ts$/.test(slash)) return false;
  if (/@Controller\s*\(/.test(text)) return true;
  if (/\bexport\s+function\s+register\w*\s*\(/.test(text)) return true;
  return false;
}

/** Index of the bracket closing the one at `open`; skips strings, templates, comments. */
function matchCloseBrace(src, open) {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    const n = src[i + 1];
    if (c === "/" && n === "/") {
      const nl = src.indexOf("\n", i);
      if (nl < 0) return -1;
      i = nl;
      continue;
    }
    if (c === "/" && n === "*") {
      const end = src.indexOf("*/", i + 2);
      if (end < 0) return -1;
      i = end + 1;
      continue;
    }
    if (c === '"' || c === "'") {
      for (i++; i < src.length && src[i] !== c && src[i] !== "\n"; i++) if (src[i] === "\\") i++;
      continue;
    }
    if (c === "`") {
      for (i++; i < src.length; i++) {
        if (src[i] === "\\") {
          i++;
          continue;
        }
        if (src[i] === "`") break;
      }
      continue;
    }
    if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function matchCloseParen(src, open) {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === "(") depth++;
    else if (c === ")") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

const NEST_ROUTE_DECO_RE =
  /@(?:Get|Post|Put|Patch|Delete)\(\s*(?:(['"`])([^'"`]*)\1)?\s*\)/g;
const HTTP_ROUTE_RE =
  /http\.(?:get|post|put|patch|delete|all)\(\s*(['"`])((?:\\.|[^'"`])*)\1\s*,/gi;
const HTTP_ROUTE_TPL_RE = /http\.all\(\s*`([^`]*(?:\$\{[^}]+\}[^`]*)*)`\s*,/gi;
const MOUNT_ROUTE_RE =
  /mount\s*\(\s*http\s*,\s*['"](get|post)['"]\s*,\s*(['"`])([^'"`]+)\2\s*,/gi;

function skipWs(src, i) {
  while (i < src.length && /\s/.test(src[i])) i++;
  return i;
}

function extractArrowOrBlockBodyAfterComma(text, commaIdx) {
  let i = skipWs(text, commaIdx + 1);
  if (text.slice(i, i + 5) === "async") i = skipWs(text, i + 5);
  if (text[i] === "(") {
    const closeParen = matchCloseParen(text, i);
    if (closeParen < 0) return null;
    i = skipWs(text, closeParen + 1);
    if (text.slice(i, i + 2) !== "=>") return null;
    i = skipWs(text, i + 2);
    if (text[i] === "{") {
      const close = matchCloseBrace(text, i);
      if (close < 0) return null;
      return { body: text.slice(i + 1, close), openBrace: i };
    }
    let end = i;
    let depth = 0;
    while (end < text.length) {
      const ch = text[end];
      if (ch === "(") depth++;
      else if (ch === ")") {
        if (depth === 0) break;
        depth--;
      }
      end++;
    }
    const exprBody = text.slice(i, end).trim();
    const callee = /^void\s+([A-Za-z_$][\w$]*)\s*\(/.exec(exprBody);
    if (callee) {
      const innerFn = extractIdentifierFunctionBody(text, callee[1], end);
      if (innerFn) return { body: innerFn };
    }
    return { body: exprBody };
  }
  const identM = /^([A-Za-z_$][\w$]*)/.exec(text.slice(i));
  if (!identM) return null;
  const refBody = extractIdentifierFunctionBody(text, identM[1], commaIdx);
  if (!refBody) return { body: "", unresolvedRef: identM[1] };
  return { body: refBody };
}

function extractIdentifierFunctionBody(text, name, beforeIdx) {
  const slice = text.slice(0, beforeIdx);
  const constRe = new RegExp(
    `\\bconst\\s+${name}\\s*=\\s*async\\s*\\([^)]*\\)\\s*=>\\s*\\{`,
    "g",
  );
  let m;
  let last = null;
  while ((m = constRe.exec(slice)) !== null) last = m;
  if (last) {
    const open = last.index + last[0].length - 1;
    const close = matchCloseBrace(text, open);
    if (close >= 0) return text.slice(open + 1, close);
  }
  const fnRe = new RegExp(`\\basync\\s+function\\s+${name}\\s*\\([^)]*\\)\\s*\\{`, "g");
  while ((m = fnRe.exec(slice)) !== null) last = m;
  if (last) {
    const open = last.index + last[0].length - 1;
    const close = matchCloseBrace(text, open);
    if (close >= 0) return text.slice(open + 1, close);
  }
  return null;
}

export function extractMountWrapperBody(text) {
  const m = /function\s+mount\s*\(/.exec(text);
  if (!m) return null;
  const paramOpen = m.index + m[0].length - 1;
  const paramClose = matchCloseParen(text, paramOpen);
  if (paramClose < 0) return null;
  let i = skipWs(text, paramClose + 1);
  if (text[i] !== "{") return null;
  const open = i;
  const close = matchCloseBrace(text, open);
  if (close < 0) return null;
  const mountBody = text.slice(open + 1, close);
  const mountBodyStart = open + 1;
  const inline = /http\[method\]\([^,]+,\s*async\s*\(/.exec(mountBody);
  if (!inline) return null;
  const arrowParamOpen = mountBodyStart + inline.index + inline[0].length - 1;
  const arrowParamClose = matchCloseParen(text, arrowParamOpen);
  if (arrowParamClose < 0) return null;
  let tail = skipWs(text, arrowParamClose + 1);
  if (text.slice(tail, tail + 2) !== "=>") return null;
  tail = skipWs(text, tail + 2);
  if (text[tail] !== "{") return null;
  const braceOpen = tail;
  const braceClose = matchCloseBrace(text, braceOpen);
  if (braceClose < 0) return null;
  return text.slice(braceOpen + 1, braceClose);
}

export function countDynamicEngineProxyRoutes(text) {
  if (!/\bregisterBankEngineProxies\b/.test(text)) return 0;
  const prefixCount = (text.match(/\benginePrefix\s*:/g) || []).length;
  const regIdx = text.indexOf("export function registerBankEngineProxies");
  if (regIdx < 0) return 0;
  const tail = text.slice(regIdx);
  const allPerLoop = (tail.match(/http\.all\(/g) || []).length;
  return prefixCount * allPerLoop;
}

/**
 * @returns {{ route: string, index: number, style: string }[]}
 */
export function findRouteDeclarations(text) {
  /** @type {{ route: string, index: number, style: string }[]} */
  const decls = [];

  let m;
  NEST_ROUTE_DECO_RE.lastIndex = 0;
  while ((m = NEST_ROUTE_DECO_RE.exec(text)) !== null) {
    decls.push({ route: m[2] ?? "", index: m.index, style: "nest" });
  }

  const dynProxyRoutes = countDynamicEngineProxyRoutes(text);

  HTTP_ROUTE_RE.lastIndex = 0;
  while ((m = HTTP_ROUTE_RE.exec(text)) !== null) {
    if (dynProxyRoutes > 0 && /^http\.all\(/i.test(m[0])) continue;
    decls.push({ route: m[2].replace(/\\\//g, "/"), index: m.index, style: "http" });
  }

  if (dynProxyRoutes === 0) {
    HTTP_ROUTE_TPL_RE.lastIndex = 0;
    while ((m = HTTP_ROUTE_TPL_RE.exec(text)) !== null) {
      decls.push({ route: m[1], index: m.index, style: "http-tpl" });
    }
  }

  MOUNT_ROUTE_RE.lastIndex = 0;
  while ((m = MOUNT_ROUTE_RE.exec(text)) !== null) {
    const method = m[1].toUpperCase();
    decls.push({ route: `${method} ${m[3]}`, index: m.index, style: "mount" });
  }

  if (dynProxyRoutes > 0) {
    const regIdx = text.indexOf("export function registerBankEngineProxies");
    for (let i = 0; i < dynProxyRoutes; i++) {
      decls.push({ route: `proxy_${i}`, index: regIdx, style: "proxy-loop" });
    }
  }

  decls.sort((a, b) => a.index - b.index);
  return decls;
}

export function countRouteDeclarations(text) {
  return findRouteDeclarations(text).length;
}

function nestHandlerFromDecoration(text, decoIndex) {
  const afterRoute = text.indexOf(")", decoIndex) + 1;
  const tail = text.slice(afterRoute);
  const lineMethodRe = /(?:^|\n)(\s*)(?:async\s+)?([a-zA-Z_][A-Za-z0-9_]*)\s*\(/gm;
  let methodM = null;
  let id = null;
  let scan;
  while ((scan = lineMethodRe.exec(tail)) !== null) {
    const lineStart = scan.index + (scan[0].startsWith("\n") ? 1 : 0);
    const lineEnd = tail.indexOf("\n", lineStart);
    const line = tail.slice(lineStart, lineEnd === -1 ? undefined : lineEnd);
    if (line.trimStart().startsWith("@")) continue;
    methodM = scan;
    id = scan[2];
    break;
  }
  if (!methodM || !id) return null;
  const paramOpen = afterRoute + methodM.index + methodM[0].length - 1;
  const paramClose = matchCloseParen(text, paramOpen);
  if (paramClose < 0) return null;
  let i = paramClose + 1;
  while (i < text.length && text[i] !== "{") i++;
  if (text[i] !== "{") return null;
  const close = matchCloseBrace(text, i);
  if (close < 0) return null;
  return { id, body: text.slice(i + 1, close) };
}

/**
 * @returns {{ handlers: { id: string, body: string, route?: string }[], unparsed: { route: string, style: string, reason: string }[] }}
 */
export function analyzeRouteHandlers(text) {
  const decls = findRouteDeclarations(text);
  /** @type {{ id: string, body: string, route?: string }[]} */
  const handlers = [];
  /** @type {{ route: string, style: string, reason: string }[]} */
  const unparsed = [];
  const mountBody = extractMountWrapperBody(text);
  let registerIdx = 0;
  let proxyIdx = 0;
  const proxyHandlerBody = extractIdentifierFunctionBody(text, "handler", text.length);

  for (const decl of decls) {
    if (decl.style === "nest") {
      const h = nestHandlerFromDecoration(text, decl.index);
      if (!h) {
        unparsed.push({ route: decl.route || "(root)", style: decl.style, reason: "nest method body" });
        continue;
      }
      handlers.push({ id: h.id, route: decl.route, body: h.body });
      continue;
    }

    if (decl.style === "mount") {
      if (!mountBody) {
        unparsed.push({ route: decl.route, style: decl.style, reason: "mount() wrapper" });
        continue;
      }
      handlers.push({ id: `mount_${registerIdx++}`, route: decl.route, body: mountBody });
      continue;
    }

    if (decl.style === "proxy-loop") {
      if (!proxyHandlerBody) {
        unparsed.push({ route: decl.route, style: decl.style, reason: "proxy handler ref" });
        continue;
      }
      handlers.push({ id: `proxy_${proxyIdx++}`, route: decl.route, body: proxyHandlerBody });
      continue;
    }

    const callEnd = text.indexOf(",", decl.index);
    if (callEnd < 0) {
      unparsed.push({ route: decl.route, style: decl.style, reason: "comma" });
      continue;
    }
    const extracted = extractArrowOrBlockBodyAfterComma(text, callEnd);
    if (!extracted) {
      unparsed.push({ route: decl.route, style: decl.style, reason: "http callback" });
      continue;
    }
    if (extracted.unresolvedRef) {
      unparsed.push({
        route: decl.route,
        style: decl.style,
        reason: `unresolved handler ref: ${extracted.unresolvedRef}`,
      });
      continue;
    }
    handlers.push({ id: `http_${registerIdx++}`, route: decl.route, body: extracted.body });
  }

  return { handlers, unparsed, declaredCount: decls.length };
}

/**
 * @returns {{ id: string, body: string, route?: string }[]}
 */
export function extractHandlers(text) {
  return analyzeRouteHandlers(text).handlers;
}

export function extractClassMethodBody(text, methodName) {
  const re = new RegExp(
    `(?:^|\\n)\\s*(?:private\\s+|public\\s+|protected\\s+)\\s*(?:async\\s+)?${methodName}\\s*\\(`,
    "gm",
  );
  const m = re.exec(text);
  if (!m) return null;
  const paramOpen = m.index + m[0].length - 1;
  const paramClose = matchCloseParen(text, paramOpen);
  if (paramClose < 0) return null;
  let i = skipWs(text, paramClose + 1);
  if (text[i] === ":") {
    while (i < text.length && text[i] !== "{") {
      if (text[i] === "(") i = matchCloseParen(text, i) + 1;
      else i++;
    }
  }
  if (text[i] !== "{") return null;
  const close = matchCloseBrace(text, i);
  if (close < 0) return null;
  return text.slice(i + 1, close);
}

export function isPublicHostBindingHandler(body) {
  if (/\bauthenticateUnifiedIndustryStaffLogin\b/.test(body)) return false;
  if (/\bdescribeLoginHostBinding\b/.test(body) || /\bjsonLoginHostBinding\b/.test(body)) return true;
  return false;
}

export function isExemptStaffStandardRoute(route = "") {
  if (route === "api/health" || route === "api/locale") return true;
  return false;
}

export function isNoTenantWebhookAck(route = "", body = "") {
  if (!route.startsWith("api/webhooks/")) return false;
  return !PRISMA_RE.test(body);
}

export function isReadOnlyPublicAck(route = "", body = "") {
  if (!route.includes("public/menu")) return false;
  return /QR_READ_ONLY|405/.test(body);
}

export function handlerHasStrictTenancy(body, strictCalleeRe, ctx = {}) {
  const { rel, handlerId, fileText, config } = ctx;
  const handlerKey = rel && handlerId ? `${rel}#${handlerId}` : "";
  if (config?.trustedHandlers?.has(handlerKey)) return true;
  if (config?.trustedKitSendHandlers?.has(handlerKey)) return true;
  if (strictCalleeRe.test(body)) return true;
  const helper = config?.desktopMutateHelper;
  if (
    helper?.methodName &&
    fileText &&
    (/\bthis\.mutate\s*\(/.test(body) || /\bawait\s+this\.mutate\s*\(/.test(body)) &&
    rel &&
    (helper.fileSuffix ? rel.includes(helper.fileSuffix) : true)
  ) {
    const methodBody = extractClassMethodBody(fileText, helper.methodName);
    if (methodBody) {
      const calleeRe = buildStrictTenantCalleeRe(
        helper.strictCallee ? [helper.strictCallee] : [],
      );
      if (calleeRe.test(methodBody)) return true;
    }
  }
  return false;
}

export function handlerPostLoginGap(body) {
  if (!/\bauthenticateUnifiedIndustryStaffLogin\b/.test(body)) return false;
  if (/\brunInSatelliteTenant\s*\(/.test(body)) return false;
  if (/\brunWithSatelliteTenant\s*\(/.test(body)) return false;
  if (/\brunWith\w+Tenant\s*\(\s*auth\.organizationId/.test(body)) return false;
  if (/\brunWith\w+Tenant\s*\(\s*\{[^}]*organizationId\s*:\s*auth/.test(body)) return false;
  return true;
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
    if (ent.isDirectory()) listTsFiles(abs, out);
    else if (ent.name.endsWith(".ts")) out.push(abs);
  }
}

export function discoverBackgroundWorkers(satRoot, excludeRelSet, extraRelPaths = []) {
  const exclude = excludeRelSet instanceof Set ? excludeRelSet : new Set(excludeRelSet ?? []);
  const srcRoot = path.join(satRoot, "src");
  const found = [];
  listTsFiles(srcRoot, found);
  const workerAbs = found.filter((abs) => {
    const base = path.basename(abs);
    if (!WORKER_FILE_RE.test(base)) return false;
    const rel = path.relative(satRoot, abs).replace(/\\/g, "/");
    return !exclude.has(rel);
  });
  for (const rel of extraRelPaths) {
    if (exclude.has(rel)) continue;
    const abs = path.join(satRoot, rel);
    if (fs.existsSync(abs)) workerAbs.push(abs);
  }
  return [...new Set(workerAbs)];
}

const TENANT_JOB_RE =
  /runWith\w*Tenant\s*\(|runInSatelliteTenant\s*\(|runWithSatelliteTenant\s*\(|runCronForEachTenant\s*\(/;

export function scanSatellite(satelliteDir, opts = {}) {
  const repoRoot = opts.root ?? root;
  const satRoot = path.join(repoRoot, satelliteDir);
  const config = opts.config ?? loadSatelliteConfig(satelliteDir);
  const allow = readAllowlistEntries(config.allowlistPath);
  const strictCalleeRe = buildStrictTenantCalleeRe(config.strictTenantWrappers);

  /** @type {string[]} */
  const errors = [];
  const counts = {
    bridgeSwallow: 0,
    processBindInHandler: 0,
    handlerMissingStrict: 0,
    postLoginGap: 0,
    lazyTenantCallback: 0,
    backgroundJob: 0,
    unparsedRoute: 0,
    routeCountMismatch: 0,
    routesDeclared: 0,
    routesScanned: 0,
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
  const nestFiles = [];
  listTsFiles(nestRoot, nestFiles);
  for (const abs of nestFiles) {
    const rel = path.relative(repoRoot, abs).replace(/\\/g, "/");
    const text = fs.readFileSync(abs, "utf8");
    if (!isNestScanFile(rel, text)) continue;
    if (allow.files.has(rel)) continue;

    if (PROCESS_BIND_RE.test(text)) {
      counts.processBindInHandler += 1;
      errors.push(`${rel}: must not read process organization bind inside request handlers`);
    }

    const { handlers, unparsed, declaredCount } = analyzeRouteHandlers(text);
  counts.routesDeclared += declaredCount;
    counts.routesScanned += handlers.length;
    if (declaredCount === 0 && !/@Controller|register\w*\(http/.test(text)) continue;
    if (declaredCount > 0 && handlers.length + unparsed.length !== declaredCount) {
      counts.routeCountMismatch += 1;
      errors.push(
        `${rel}: route inventory mismatch declared=${declaredCount} scanned=${handlers.length} unparsed=${unparsed.length}`,
      );
    }
    for (const u of unparsed) {
      counts.unparsedRoute += 1;
      errors.push(
        `${rel} (${u.route}): unparsed route handler (${u.style}: ${u.reason})`,
      );
    }

    for (const h of handlers) {
      const key = `${rel}#${h.id}`;
      if (allow.handlers.has(key)) continue;

      if (handlerPostLoginGap(h.body)) {
        counts.postLoginGap += 1;
        errors.push(
          `${key} (${h.route ?? "route"}): after authenticateUnifiedIndustryStaffLogin require runInSatelliteTenant / runWithSatelliteTenant (or satellite strict wrapper)`,
        );
      }

      if (isPublicHostBindingHandler(h.body)) continue;
      if (isExemptStaffStandardRoute(h.route)) continue;
      if (isNoTenantWebhookAck(h.route, h.body)) continue;
      if (isReadOnlyPublicAck(h.route, h.body)) continue;
      if (
        handlerHasStrictTenancy(h.body, strictCalleeRe, {
          rel,
          handlerId: h.id,
          fileText: text,
          config,
        })
      ) {
        continue;
      }

      counts.handlerMissingStrict += 1;
      errors.push(
        `${key} (${h.route ?? "route"}): handler must run inside a strict tenant wrapper or be allowlisted`,
      );
    }

    if (LAZY_PRISMA_CALLBACK_RE.test(text)) {
      counts.lazyTenantCallback += 1;
      errors.push(`${rel}: runWithSatelliteTenant must use async () => await prisma… (lazy PrismaPromise)`);
    }
  }

  const workers = discoverBackgroundWorkers(
    satRoot,
    config.backgroundJobExclude,
    config.backgroundJobs ?? [],
  );
  for (const abs of workers) {
    const rel = path.relative(repoRoot, abs).replace(/\\/g, "/");
    const text = fs.readFileSync(abs, "utf8");
    if (!PRISMA_RE.test(text)) continue;
    if (LAZY_PRISMA_CALLBACK_RE.test(text)) {
      counts.backgroundJob += 1;
      errors.push(`${rel}: runWithSatelliteTenant must use async () => await prisma…`);
    }
    if (!TENANT_JOB_RE.test(text) && !text.includes("runCronForEachTenant")) {
      counts.backgroundJob += 1;
      errors.push(`${rel}: background worker Prisma must use runWithSatelliteTenant / runCronForEachTenant`);
    }
  }

  const total =
    counts.bridgeSwallow +
    counts.processBindInHandler +
    counts.handlerMissingStrict +
    counts.postLoginGap +
    counts.lazyTenantCallback +
    counts.backgroundJob +
    counts.unparsedRoute +
    counts.routeCountMismatch;

  return { satelliteDir, enforce: config.enforce, errors, counts, total };
}

export function runCheck(opts = {}) {
  const repoRoot = opts.root ?? root;
  const satellites = opts.satellites ?? NEST_SATELLITE_DIRS;
  const results = satellites.map((dir) => scanSatellite(dir, { root: repoRoot }));

  const enforcedFailures = [];
  for (const r of results) {
    if (r.enforce && r.errors.length > 0) {
      enforcedFailures.push(...r.errors.map((e) => `  - ${e}`));
    }
  }

  return { results, enforcedFailures, ok: enforcedFailures.length === 0 };
}

function printHumanReport({ results, enforcedFailures }) {
  console.log("check-nest-request-tenant — per-satellite violation counts (report-only satellites do not fail CI):\n");
  for (const r of results) {
    const mode = r.enforce ? "enforce" : "report-only";
    const c = r.counts;
    console.log(
      `  ${r.satelliteDir} [${mode}]: total=${r.total} routes declared=${c.routesDeclared} scanned=${c.routesScanned} (bridgeSwallow=${c.bridgeSwallow}, processBind=${c.processBindInHandler}, postLoginGap=${c.postLoginGap}, handlerMissingStrict=${c.handlerMissingStrict}, unparsed=${c.unparsedRoute}, mismatch=${c.routeCountMismatch}, lazyCallback=${c.lazyTenantCallback}, workers=${c.backgroundJob})`,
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