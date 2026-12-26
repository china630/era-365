import { NextRequest, NextResponse } from "next/server";
import {
  orchAccessCookieOptions,
  orchRefreshCookieOptions,
  ORCH_ACCESS_COOKIE,
  ORCH_REFRESH_COOKIE,
} from "../../../../lib/orch-bff-cookies";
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
  const res = NextResponse.json(data);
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