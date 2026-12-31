import { NextRequest, NextResponse } from "next/server";
import {
  clearOrchCookieOptions,
  ORCH_ACCESS_COOKIE,
  ORCH_REFRESH_COOKIE,
} from "../../../../lib/orch-bff-cookies";
import { orchApiUrl, readOrchBffTokens } from "../../../../lib/orch-bff-server";

function logoutForwardHeaders(input: {
  accessToken?: string | null;
  refreshToken?: string | null;
  authorizationHeader?: string | null;
}): Record<string, string> | null {
  const parts: string[] = [];
  if (input.accessToken?.trim()) {
    parts.push(`${ORCH_ACCESS_COOKIE}=${input.accessToken.trim()}`);
  }
  if (input.refreshToken?.trim()) {
    parts.push(`${ORCH_REFRESH_COOKIE}=${input.refreshToken.trim()}`);
  }
  const headers: Record<string, string> = {};
  if (parts.length) headers.Cookie = parts.join("; ");
  if (input.authorizationHeader?.trim()) {
    headers.Authorization = input.authorizationHeader.trim();
  }
  if (!parts.length && !headers.Authorization) return null;
  return headers;
}

export async function POST(req: NextRequest) {
  const { accessToken, refreshToken } = await readOrchBffTokens();
  const forward = logoutForwardHeaders({
    accessToken,
    refreshToken,
    authorizationHeader: req.headers.get("authorization"),
  });
  if (forward) {
    await fetch(orchApiUrl("/auth/logout"), { method: "POST", headers: forward }).catch(
      () => undefined,
    );
  }

  const cleared = clearOrchCookieOptions();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ORCH_ACCESS_COOKIE, "", { ...cleared, maxAge: 0 });
  res.cookies.set(ORCH_REFRESH_COOKIE, "", { ...cleared, maxAge: 0 });
  return res;
}