import { NextResponse } from "next/server";
import {
  accessExpiresAtMs,
  sessionUserFromAccessToken,
} from "../../../../lib/fin-bff-jwt";
import {
  applyRefreshedTokensToResponse,
  refreshFinanceTokensFromCookies,
} from "../../../../lib/fin-bff-refresh-upstream";
import { readFinBffTokens } from "../../../../lib/fin-bff-server";

export async function GET() {
  let { accessToken, refreshToken } = await readFinBffTokens();
  const accessUser = accessToken ? sessionUserFromAccessToken(accessToken) : null;
  if ((!accessToken || !accessUser) && refreshToken) {
    const rotated = await refreshFinanceTokensFromCookies();
    if (rotated.ok) {
      accessToken = rotated.accessToken;
      const res = NextResponse.json(buildSessionBody(accessToken, true));
      applyRefreshedTokensToResponse(res, rotated);
      return res;
    }
    if (rotated.status === 503) {
      return NextResponse.json(
        { error: "Session revocation store unavailable" },
        { status: 503 },
      );
    }
  }
  if (!accessToken || !accessUser) {
    return NextResponse.json({
      authenticated: false,
      user: null,
      expiresAt: null,
    });
  }
  return NextResponse.json(buildSessionBody(accessToken, Boolean(refreshToken)));
}

function buildSessionBody(accessToken: string, hasRefresh: boolean) {
  const user = sessionUserFromAccessToken(accessToken);
  if (!user) {
    return {
      authenticated: false,
      user: null,
      expiresAt: null,
    };
  }
  return {
    authenticated: true,
    user,
    expiresAt: accessExpiresAtMs(accessToken),
    hasRefresh,
  };
}