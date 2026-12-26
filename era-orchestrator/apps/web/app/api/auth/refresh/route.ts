import { NextResponse } from "next/server";
import {
  accessExpiresAtMs,
  sessionUserFromAccessToken,
} from "../../../../lib/orch-bff-jwt";
import {
  applyRefreshedTokensToResponse,
  refreshOrchestratorTokensFromCookies,
} from "../../../../lib/orch-bff-refresh-upstream";
import {
  clearOrchCookieOptions,
  ORCH_ACCESS_COOKIE,
  ORCH_REFRESH_COOKIE,
} from "../../../../lib/orch-bff-cookies";

export async function POST() {
  const rotated = await refreshOrchestratorTokensFromCookies();
  if (!rotated.ok) {
    const cleared = clearOrchCookieOptions();
    const res = NextResponse.json(
      { authenticated: false, error: "Refresh failed" },
      { status: 401 },
    );
    res.cookies.set(ORCH_ACCESS_COOKIE, "", { ...cleared, maxAge: 0 });
    res.cookies.set(ORCH_REFRESH_COOKIE, "", { ...cleared, maxAge: 0 });
    return res;
  }
  const user = sessionUserFromAccessToken(rotated.accessToken);
  const res = NextResponse.json({
    authenticated: true,
    user,
    expiresAt: accessExpiresAtMs(rotated.accessToken),
  });
  applyRefreshedTokensToResponse(res, rotated);
  return res;
}