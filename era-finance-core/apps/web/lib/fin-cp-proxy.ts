import { NextRequest, NextResponse } from "next/server";
import { decodeJwtPayload } from "./fin-bff-jwt";
import { controlPlaneApiUrl } from "./fin-bff-server";

const FORWARD_REQUEST_HEADERS = new Set([
  "accept",
  "accept-language",
  "content-type",
  "content-length",
  "if-none-match",
  "if-modified-since",
  "x-request-id",
  "x-organization-id",
  "x-era-method",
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

/** Public CP paths only — never `/internal/*`. */
export function resolvePublicCpProxyPath(segments: string[]): string | null {
  for (const seg of segments) {
    if (segmentLooksUnsafe(seg)) return null;
  }
  const path = `/${segments.join("/")}`;
  const normalized = path.replace(/\/+/g, "/");
  if (normalized.toLowerCase().includes("/internal")) return null;
  if (normalized.startsWith("/internal")) return null;

  const allowed =
    normalized === "/memberships" ||
    normalized.startsWith("/auth/") ||
    normalized.startsWith("/v1/") ||
    normalized.startsWith("/platform/");
  return allowed ? normalized : null;
}

function pickForwardHeaders(req: NextRequest): Headers {
  const headers = new Headers();
  for (const [key, value] of req.headers.entries()) {
    const lower = key.toLowerCase();
    if (FORWARD_REQUEST_HEADERS.has(lower)) {
      headers.set(key, value);
    }
  }
  return headers;
}

function sanitizeResponseHeaders(upstream: Headers): Headers {
  const out = new Headers();
  upstream.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (lower === "set-cookie") return;
    if (
      lower === "transfer-encoding" ||
      lower === "connection" ||
      lower === "keep-alive"
    ) {
      return;
    }
    out.set(key, value);
  });
  return out;
}

export async function proxyToControlPlane(input: {
  request: NextRequest;
  upstreamPath: string;
  accessToken: string | null;
}): Promise<NextResponse> {
  const target = new URL(controlPlaneApiUrl(input.upstreamPath));
  input.request.nextUrl.searchParams.forEach((value, key) => {
    target.searchParams.set(key, value);
  });

  const headers = pickForwardHeaders(input.request);
  if (input.accessToken) {
    headers.set("Authorization", `Bearer ${input.accessToken}`);
    if (!headers.has("x-organization-id")) {
      const payload = decodeJwtPayload(input.accessToken);
      const orgId = payload?.organizationId;
      if (typeof orgId === "string" && orgId) {
        headers.set("x-organization-id", orgId);
      }
    }
  }

  let body =
    input.request.method === "GET" || input.request.method === "HEAD"
      ? undefined
      : await input.request.arrayBuffer();

  if (
    input.request.method === "POST" &&
    input.upstreamPath === "/v1/support/conversations" &&
    body
  ) {
    try {
      const parsed = JSON.parse(new TextDecoder().decode(body)) as Record<string, unknown>;
      delete parsed.satellite;
      parsed.satellite = "finance_core";
      body = new TextEncoder().encode(JSON.stringify(parsed)).buffer;
    } catch {
      body = new TextEncoder().encode(JSON.stringify({ satellite: "finance_core" })).buffer;
    }
  }

  const upstream = await fetch(target.toString(), {
    method: input.request.method,
    headers,
    body,
    redirect: "manual",
  });

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: sanitizeResponseHeaders(upstream.headers),
  });
}