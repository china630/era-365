#!/usr/bin/env node
/**
 * Scaffold Next.js staff auth BFF routes + lib helpers for industry satellites.
 * Usage: node scripts/scaffold-satellite-unified-auth-bff.mjs [era-clinic ...]
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");

const SATELLITES = [
  { dir: "era-clinic", service: "industry_clinic", nestEnv: "CLINIC_NEST_URL", defaultNest: "http://127.0.0.1:13203" },
  { dir: "era-hotel-pms", service: "industry_hotel_pms", nestEnv: "HOTEL_NEST_URL", defaultNest: "http://127.0.0.1:13201" },
  { dir: "era-fnb-pos", service: "industry_fnb_pos", nestEnv: "FNB_NEST_URL", defaultNest: "http://127.0.0.1:13202" },
  { dir: "era-retail-pos", service: "industry_retail", nestEnv: "RETAIL_NEST_URL", defaultNest: "http://127.0.0.1:13204" },
  { dir: "era-logistics", service: "industry_logistics", nestEnv: "LOGISTICS_NEST_URL", defaultNest: "http://127.0.0.1:13205" },
  { dir: "era-construction", service: "industry_construction", nestEnv: "CONSTRUCTION_NEST_URL", defaultNest: "http://127.0.0.1:13206" },
  { dir: "era-crm", service: "industry_crm", nestEnv: "CRM_NEST_URL", defaultNest: "http://127.0.0.1:13207" },
  { dir: "era-auto-service", service: "industry_auto_service", nestEnv: "AUTO_NEST_URL", defaultNest: "http://127.0.0.1:13208" },
  { dir: "era-wholesale", service: "industry_wholesale", nestEnv: "WHOLESALE_NEST_URL", defaultNest: "http://127.0.0.1:13209" },
  { dir: "era-bank", service: "industry_banking", nestEnv: "BANK_NEST_URL", defaultNest: "http://127.0.0.1:13210" },
];

const targets = process.argv.slice(2).length
  ? SATELLITES.filter((s) => process.argv.slice(2).includes(s.dir))
  : SATELLITES;

function writeIfChanged(filePath, content) {
  const prev = fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : "";
  if (prev === content) return false;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, "utf8");
  return true;
}

function libSatBffConfig(service) {
  return `import type { StaffSessionServiceKey } from "@era/contracts";

export const SAT_STAFF_SERVICE: StaffSessionServiceKey = "${service}";

if (!process.env.STAFF_SESSION_SERVICE_KEY) {
  process.env.STAFF_SESSION_SERVICE_KEY = SAT_STAFF_SERVICE;
}
`;
}

function libSatBffServer(nestEnv, defaultNest) {
  return `import { cookies } from "next/headers";
import {
  satelliteStaffAccessCookieName,
  satelliteStaffRefreshCookieName,
} from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "./sat-bff-config";

export const SATELLITE_NEST_URL =
  process.env.SATELLITE_NEST_URL ??
  process.env.${nestEnv} ??
  "${defaultNest}";

export function satNestApiUrl(apiPath: string): string {
  const base = SATELLITE_NEST_URL.replace(/\\/$/, "");
  const normalized = apiPath.startsWith("/") ? apiPath : \`/\${apiPath}\`;
  return \`\${base}\${normalized}\`;
}

export async function readSatBffTokens(): Promise<{
  accessToken: string | null;
  refreshToken: string | null;
}> {
  const jar = await cookies();
  const access = satelliteStaffAccessCookieName(SAT_STAFF_SERVICE);
  const refresh = satelliteStaffRefreshCookieName(SAT_STAFF_SERVICE);
  return {
    accessToken: jar.get(access)?.value ?? null,
    refreshToken: jar.get(refresh)?.value ?? null,
  };
}
`;
}

function routeLogin() {
  return `import { NextRequest, NextResponse } from "next/server";
import { parseSatelliteStaffCookiesFromUpstreamHeaders } from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "../../../lib/sat-bff-config";
import {
  satelliteStaffAccessCookieOptions,
  satelliteStaffRefreshCookieOptions,
  satelliteStaffAccessCookieName,
  satelliteStaffRefreshCookieName,
  sessionUserFromSatelliteAccessToken,
} from "@era/satellite-kit";
import { satNestApiUrl } from "../../../lib/sat-bff-server";

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const upstream = await fetch(satNestApiUrl("/api/auth/login"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await upstream.text();
  if (!upstream.ok) {
    return new NextResponse(text, {
      status: upstream.status,
      headers: { "Content-Type": "application/json" },
    });
  }
  const data = JSON.parse(text) as Record<string, unknown>;
  const cookies = parseSatelliteStaffCookiesFromUpstreamHeaders(
    upstream.headers,
    SAT_STAFF_SERVICE,
  );
  if (!cookies.accessToken) {
    return NextResponse.json({ error: "No access token" }, { status: 502 });
  }
  const user =
    sessionUserFromSatelliteAccessToken(cookies.accessToken) ??
    (data.user && typeof data.user === "object"
      ? {
          id: String((data.user as Record<string, unknown>).id ?? ""),
          email: String((data.user as Record<string, unknown>).email ?? ""),
          organizationId:
            typeof (data.user as Record<string, unknown>).organizationId === "string"
              ? ((data.user as Record<string, unknown>).organizationId as string)
              : null,
          role:
            typeof (data.user as Record<string, unknown>).role === "string"
              ? ((data.user as Record<string, unknown>).role as string)
              : null,
          login: null,
          fullName: null,
          isOwner: false,
          permissions: [],
        }
      : null);
  const res = NextResponse.json({
    authenticated: true,
    user,
    data: { ...data, token: undefined, accessToken: undefined, refreshToken: undefined },
  });
  const accessName = satelliteStaffAccessCookieName(SAT_STAFF_SERVICE);
  const refreshName = satelliteStaffRefreshCookieName(SAT_STAFF_SERVICE);
  res.cookies.set(accessName, cookies.accessToken, satelliteStaffAccessCookieOptions(SAT_STAFF_SERVICE));
  if (cookies.refreshToken) {
    res.cookies.set(
      refreshName,
      cookies.refreshToken,
      satelliteStaffRefreshCookieOptions(SAT_STAFF_SERVICE),
    );
  }
  return res;
}
`;
}

function routeLogout() {
  return `import { NextResponse } from "next/server";
import {
  satelliteStaffAccessCookieName,
  satelliteStaffRefreshCookieName,
  satelliteStaffBffClearCookieOptions,
} from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "../../../lib/sat-bff-config";
import { satNestApiUrl, readSatBffTokens } from "../../../lib/sat-bff-server";

export async function POST() {
  const { accessToken } = await readSatBffTokens();
  if (accessToken) {
    await fetch(satNestApiUrl("/api/auth/logout"), {
      method: "POST",
      headers: {
        Cookie: \`\${satelliteStaffAccessCookieName(SAT_STAFF_SERVICE)}=\${accessToken}\`,
      },
    }).catch(() => undefined);
  }
  const res = NextResponse.json({ ok: true });
  const clearOpts = satelliteStaffBffClearCookieOptions(SAT_STAFF_SERVICE);
  const access = satelliteStaffAccessCookieName(SAT_STAFF_SERVICE);
  const refresh = satelliteStaffRefreshCookieName(SAT_STAFF_SERVICE);
  res.cookies.set(access, "", clearOpts);
  res.cookies.set(refresh, "", clearOpts);
  return res;
}
`;
}

function routeRefresh() {
  return `import { NextResponse } from "next/server";
import { parseSatelliteStaffCookiesFromUpstreamHeaders } from "@era/satellite-kit";
import {
  satelliteStaffAccessCookieName,
  satelliteStaffRefreshCookieName,
  satelliteStaffAccessCookieOptions,
  satelliteStaffRefreshCookieOptions,
  sessionUserFromSatelliteAccessToken,
  satelliteAccessExpiresAtMs,
} from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "../../../lib/sat-bff-config";
import { readSatBffTokens, satNestApiUrl } from "../../../lib/sat-bff-server";

export async function POST() {
  const { refreshToken } = await readSatBffTokens();
  if (!refreshToken) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
  const refreshName = satelliteStaffRefreshCookieName(SAT_STAFF_SERVICE);
  const upstream = await fetch(satNestApiUrl("/api/auth/refresh"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: \`\${refreshName}=\${refreshToken}\`,
    },
  });
  if (!upstream.ok) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
  const cookies = parseSatelliteStaffCookiesFromUpstreamHeaders(
    upstream.headers,
    SAT_STAFF_SERVICE,
  );
  if (!cookies.accessToken) {
    return NextResponse.json({ error: "No access token" }, { status: 502 });
  }
  const user = sessionUserFromSatelliteAccessToken(cookies.accessToken);
  const res = NextResponse.json({
    authenticated: true,
    user,
    expiresAt: satelliteAccessExpiresAtMs(cookies.accessToken),
  });
  const accessName = satelliteStaffAccessCookieName(SAT_STAFF_SERVICE);
  res.cookies.set(accessName, cookies.accessToken, satelliteStaffAccessCookieOptions(SAT_STAFF_SERVICE));
  if (cookies.refreshToken) {
    res.cookies.set(refreshName, cookies.refreshToken, satelliteStaffRefreshCookieOptions(SAT_STAFF_SERVICE));
  }
  return res;
}
`;
}

function routeSession() {
  return `import { NextResponse } from "next/server";
import {
  sessionUserFromVerifiedSatelliteAccessToken,
  satelliteAccessExpiresAtMs,
} from "@era/satellite-kit";
import { readSatBffTokens, satNestApiUrl } from "../../../lib/sat-bff-server";
import { SAT_STAFF_SERVICE } from "../../../lib/sat-bff-config";
import {
  parseSatelliteStaffCookiesFromUpstreamHeaders,
  satelliteStaffAccessCookieOptions,
  satelliteStaffRefreshCookieOptions,
  satelliteStaffAccessCookieName,
  satelliteStaffRefreshCookieName,
} from "@era/satellite-kit";

export async function GET() {
  let { accessToken, refreshToken } = await readSatBffTokens();
  let user = accessToken ? await sessionUserFromVerifiedSatelliteAccessToken(accessToken) : null;
  if ((!accessToken || !user) && refreshToken) {
    const refreshName = satelliteStaffRefreshCookieName(SAT_STAFF_SERVICE);
    const upstream = await fetch(satNestApiUrl("/api/auth/refresh"), {
      method: "POST",
      headers: { Cookie: \`\${refreshName}=\${refreshToken}\` },
    });
    if (upstream.ok) {
      const cookies = parseSatelliteStaffCookiesFromUpstreamHeaders(
        upstream.headers,
        SAT_STAFF_SERVICE,
      );
      accessToken = cookies.accessToken ?? null;
      user = accessToken ? await sessionUserFromVerifiedSatelliteAccessToken(accessToken) : null;
      if (accessToken && user) {
        const res = NextResponse.json({
          authenticated: true,
          user,
          expiresAt: satelliteAccessExpiresAtMs(accessToken),
        });
        const accessName = satelliteStaffAccessCookieName(SAT_STAFF_SERVICE);
        res.cookies.set(accessName, accessToken, satelliteStaffAccessCookieOptions(SAT_STAFF_SERVICE));
        if (cookies.refreshToken) {
          res.cookies.set(
            refreshName,
            cookies.refreshToken,
            satelliteStaffRefreshCookieOptions(SAT_STAFF_SERVICE),
          );
        }
        return res;
      }
    }
  }
  if (!accessToken || !user) {
    return NextResponse.json({ authenticated: false, user: null });
  }
  return NextResponse.json({
    authenticated: true,
    user,
    expiresAt: satelliteAccessExpiresAtMs(accessToken),
  });
}
`;
}

function routeSsoExchange() {
  return routeLogin().replace(
    'satNestApiUrl("/api/auth/login")',
    'satNestApiUrl("/api/auth/sso/exchange")',
  );
}

const ROUTES = {
  "app/api/auth/login/route.ts": routeLogin,
  "app/api/auth/logout/route.ts": routeLogout,
  "app/api/auth/refresh/route.ts": routeRefresh,
  "app/api/auth/session/route.ts": routeSession,
  "app/api/auth/sso/exchange/route.ts": routeSsoExchange,
};

let changed = 0;
for (const sat of targets) {
  const base = path.join(ROOT, sat.dir);
  if (!fs.existsSync(base)) {
    console.warn("skip missing", sat.dir);
    continue;
  }
  const libDir = fs.existsSync(path.join(base, "src/lib"))
    ? path.join(base, "src/lib")
    : path.join(base, "lib");
  if (writeIfChanged(path.join(libDir, "sat-bff-config.ts"), libSatBffConfig(sat.service))) changed++;
  if (writeIfChanged(path.join(libDir, "sat-bff-server.ts"), libSatBffServer(sat.nestEnv, sat.defaultNest))) changed++;
  for (const [rel, fn] of Object.entries(ROUTES)) {
    const appRoot = fs.existsSync(path.join(base, "app")) ? base : base;
    const full = path.join(appRoot, rel);
    if (writeIfChanged(full, fn())) changed++;
  }
  console.log("scaffolded", sat.dir);
}
console.log("files written/updated:", changed);