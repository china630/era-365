import { getBearerOrCookieToken } from "../auth/middleware-helpers";
import { mintStaffCpSessionTokens } from "../auth/orchestrator-staff-auth";
import { authCookieName, verifySatelliteSession } from "../auth/session";
import type { KitHeaderSource } from "../http/kit-call";
import { kitJson, type KitHttpResult } from "../tenancy/organization-bind";
import {
  resolveControlPlaneBearerToken,
  resolveOrchestratorBaseUrl,
} from "../tenancy/resolve-orchestrator-url";

const FORWARD_REQUEST_HEADERS = new Set([
  "accept",
  "accept-language",
  "content-type",
  "content-length",
  "if-none-match",
  "if-modified-since",
  "x-request-id",
]);

function segmentLooksUnsafe(segment: string): boolean {
  const raw = segment.trim();
  if (!raw) return true;
  if (raw === "." || raw === "..") return true;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return true;
  }
  if (decoded === "." || decoded === "..") return true;
  const lower = raw.toLowerCase();
  if (lower.includes("%2e") || lower.includes("..")) return true;
  return false;
}

/** Staff session API only — not admin console or webhooks. */
export function resolveSupportStaffProxyPath(segments: string[]): string | null {
  for (const seg of segments) {
    if (segmentLooksUnsafe(seg)) return null;
  }
  const path = `/${segments.join("/")}`.replace(/\/+/g, "/");
  if (!path.startsWith("/v1/support/")) return null;
  if (path.includes("/admin") || path.includes("/webhooks")) return null;
  if (path === "/v1/support" || path === "/v1/support/") return null;
  return path;
}

export function resolveSupportSatelliteKeyFromEnv(): string {
  return (
    process.env.ERA_SATELLITE_KEY?.trim() ||
    process.env.ERA_SUPPORT_SATELLITE_KEY?.trim() ||
    ""
  );
}

function cookieReader(header: string | null) {
  const jar = new Map<string, string>();
  for (const part of (header ?? "").split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const name = part.slice(0, eq).trim();
    const raw = part.slice(eq + 1).trim();
    try {
      jar.set(name, decodeURIComponent(raw));
    } catch {
      jar.set(name, raw);
    }
  }
  return {
    get(name: string) {
      const value = jar.get(name);
      return value === undefined ? undefined : { value };
    },
  };
}

function pickForwardHeaders(headers: KitHeaderSource): Headers {
  const out = new Headers();
  for (const key of FORWARD_REQUEST_HEADERS) {
    const value = headers.get(key);
    if (value) out.set(key, value);
  }
  return out;
}

async function rewriteConversationCreateBody(
  upstreamPath: string,
  method: string,
  body: ArrayBuffer | undefined,
  satelliteKey: string,
): Promise<ArrayBuffer | undefined> {
  if (method !== "POST" || upstreamPath !== "/v1/support/conversations") return body;
  if (!satelliteKey) return body;
  try {
    const text = body ? new TextDecoder().decode(body) : "{}";
    const parsed = JSON.parse(text) as Record<string, unknown>;
    parsed.satellite = satelliteKey;
    return new TextEncoder().encode(JSON.stringify(parsed)).buffer;
  } catch {
    return new TextEncoder().encode(JSON.stringify({ satellite: satelliteKey })).buffer;
  }
}

export type SupportBffInput = {
  headers: KitHeaderSource;
  method: string;
  pathSegments: string[];
  body?: ArrayBuffer;
  search?: string;
  cookieName?: string;
  satelliteKey?: string;
};

/**
 * BFF: verify local staff httpOnly session, mint Orchestrator CP bearer S2S,
 * proxy `GET/POST /v1/support/*` (staff paths only). Overwrites `satellite`
 * on conversation create from server env — client values are not trusted.
 */
export async function proxySupportStaffBff(input: SupportBffInput): Promise<KitHttpResult> {
  const upstreamPath = resolveSupportStaffProxyPath(input.pathSegments);
  if (!upstreamPath) return kitJson({ error: "Forbidden path" }, 403);

  const token = getBearerOrCookieToken(
    cookieReader(input.headers.get("cookie")),
    input.headers,
    input.cookieName ?? authCookieName(),
  );
  if (!token) return kitJson({ error: "Unauthorized" }, 401);

  let sub: string;
  let organizationId: string;
  try {
    const session = await verifySatelliteSession(token);
    sub = session.sub?.trim() ?? "";
    organizationId = session.organizationId?.trim() ?? "";
  } catch {
    return kitJson({ error: "Invalid session" }, 401);
  }
  if (!sub || !organizationId) return kitJson({ error: "Unauthorized" }, 401);

  const serviceToken = resolveControlPlaneBearerToken();
  if (!serviceToken) return kitJson({ error: "Support proxy unavailable" }, 503);

  const cpTokens = await mintStaffCpSessionTokens({
    controlPlaneBaseUrl: resolveOrchestratorBaseUrl(),
    serviceToken,
    userId: sub,
    organizationId,
  });
  if (!cpTokens?.accessToken) return kitJson({ error: "Unauthorized" }, 401);

  const satelliteKey = (input.satelliteKey ?? resolveSupportSatelliteKeyFromEnv()).trim();
  const rewrittenBody = await rewriteConversationCreateBody(
    upstreamPath,
    input.method.toUpperCase(),
    input.body,
    satelliteKey,
  );

  const target = new URL(
    `${resolveOrchestratorBaseUrl()}${upstreamPath}${input.search ?? ""}`,
  );
  const forwardHeaders = pickForwardHeaders(input.headers);
  forwardHeaders.set("Authorization", `Bearer ${cpTokens.accessToken}`);
  forwardHeaders.set("x-organization-id", organizationId);

  const upstream = await fetch(target.toString(), {
    method: input.method,
    headers: forwardHeaders,
    body:
      input.method === "GET" || input.method === "HEAD"
        ? undefined
        : rewrittenBody,
    redirect: "manual",
  });

  const responseBody = await upstream.arrayBuffer();
  const outHeaders: Record<string, string> = {
    "Cache-Control": "no-store",
  };
  const contentType = upstream.headers.get("content-type");
  if (contentType) outHeaders["content-type"] = contentType;

  let body: unknown = null;
  if (responseBody.byteLength > 0) {
    const text = new TextDecoder().decode(responseBody);
    try {
      body = JSON.parse(text) as unknown;
    } catch {
      body = { error: "Upstream response was not JSON" };
      return kitJson(body, upstream.status >= 400 ? upstream.status : 502, outHeaders);
    }
  }

  return {
    status: upstream.status,
    body,
    headers: outHeaders,
  };
}