import { NextResponse } from "next/server";
import {
  accessExpiresAtMs,
  sessionUserFromAccessToken,
} from "../../../../lib/orch-bff-jwt";
import {
  applyRefreshedTokensToResponse,
  refreshOrchestratorTokensFromCookies,
} from "../../../../lib/orch-bff-refresh-upstream";
import { orchBffAccessTokenRevoked } from "../../../../lib/orch-bff-revocation";
import { readOrchBffTokens } from "../../../../lib/orch-bff-server";

export async function GET() {
  let { accessToken, refreshToken } = await readOrchBffTokens();
  if (!accessToken && refreshToken) {
    const rotated = await refreshOrchestratorTokensFromCookies();
    if (rotated.ok) {
      accessToken = rotated.accessToken;
      const res = NextResponse.json(buildSessionBody(accessToken, true));
      applyRefreshedTokensToResponse(res, {
        accessToken: rotated.accessToken,
        refreshToken: rotated.refreshToken,
      });
      return res;
    }
  }
  if (!accessToken) {
    return NextResponse.json({
      authenticated: false,
      user: null,
      expiresAt: null,
    });
  }
  if (await orchBffAccessTokenRevoked(accessToken)) {
    return NextResponse.json(
      { authenticated: false, user: null, expiresAt: null },
      { status: 401 },
    );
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