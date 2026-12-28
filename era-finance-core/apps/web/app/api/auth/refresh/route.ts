import { NextResponse } from "next/server";
import {
  accessExpiresAtMs,
  sessionUserFromAccessToken,
} from "../../../../lib/fin-bff-jwt";
import {
  applyRefreshedTokensToResponse,
  clearAllFinanceBffCookies,
  refreshFinanceTokensFromCookies,
} from "../../../../lib/fin-bff-refresh-upstream";

export async function POST() {
  const rotated = await refreshFinanceTokensFromCookies();
  if (!rotated.ok) {
    const res = NextResponse.json(
      { authenticated: false, error: "Refresh failed" },
      { status: 401 },
    );
    clearAllFinanceBffCookies(res);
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