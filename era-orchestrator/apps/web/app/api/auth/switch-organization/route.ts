import { NextRequest, NextResponse } from "next/server";
import {
  orchAccessCookieOptions,
  orchRefreshCookieOptions,
  ORCH_ACCESS_COOKIE,
  ORCH_REFRESH_COOKIE,
} from "../../../../lib/orch-bff-cookies";
import { sessionUserFromAccessToken } from "../../../../lib/orch-bff-jwt";
import { orchApiUrl, readOrchBffTokens } from "../../../../lib/orch-bff-server";

export async function POST(req: NextRequest) {
  const { accessToken } = await readOrchBffTokens();
  if (!accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let body: { organizationId?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!body.organizationId?.trim()) {
    return NextResponse.json({ error: "organizationId required" }, { status: 400 });
  }

  const upstream = await fetch(orchApiUrl("/auth/switch-organization"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ organizationId: body.organizationId }),
  });
  const text = await upstream.text();
  if (!upstream.ok) {
    return new NextResponse(text, {
      status: upstream.status,
      headers: { "Content-Type": "application/json" },
    });
  }
  const data = JSON.parse(text) as {
    accessToken?: string;
    refreshToken?: string;
    claims?: Record<string, unknown>;
  };
  if (!data.accessToken) {
    return NextResponse.json({ error: "No access token" }, { status: 502 });
  }

  const user =
    sessionUserFromAccessToken(data.accessToken) ??
    (data.claims && typeof data.claims === "object"
      ? {
          id: String(data.claims.sub ?? ""),
          email: String(data.claims.email ?? ""),
          organizationId:
            typeof data.claims.organizationId === "string"
              ? data.claims.organizationId
              : null,
          role:
            typeof data.claims.role === "string" ? data.claims.role : null,
          isSuperAdmin: data.claims.isSuperAdmin === true,
          isOwner: data.claims.isOwner === true,
          permissions: Array.isArray(data.claims.permissions)
            ? data.claims.permissions.map(String)
            : [],
        }
      : null);

  const res = NextResponse.json({
    authenticated: true,
    user,
    claims: data.claims ?? null,
  });
  res.cookies.set(ORCH_ACCESS_COOKIE, data.accessToken, orchAccessCookieOptions());
  if (data.refreshToken) {
    res.cookies.set(
      ORCH_REFRESH_COOKIE,
      data.refreshToken,
      orchRefreshCookieOptions(),
    );
  }
  return res;
}