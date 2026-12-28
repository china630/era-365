import {
  orchAccessCookieOptions,
  orchRefreshCookieOptions,
  ORCH_ACCESS_COOKIE,
  ORCH_REFRESH_COOKIE,
} from "./orch-bff-cookies";
import { orchApiUrl, readOrchBffTokens } from "./orch-bff-server";

export type RefreshUpstreamResult =
  | { ok: true; accessToken: string; refreshToken?: string }
  | { ok: false };

/** Server-only: rotate CP tokens using the httpOnly refresh cookie. */
export async function refreshOrchestratorTokensFromCookies(): Promise<RefreshUpstreamResult> {
  const { refreshToken } = await readOrchBffTokens();
  if (!refreshToken) return { ok: false };
  const upstream = await fetch(orchApiUrl("/auth/token/refresh"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });
  if (!upstream.ok) return { ok: false };
  const data = (await upstream.json()) as {
    accessToken?: string;
    refreshToken?: string;
  };
  if (!data.accessToken) return { ok: false };
  return {
    ok: true,
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
  };
}

export function applyRefreshedTokensToResponse(
  res: import("next/server").NextResponse,
  tokens: { accessToken: string; refreshToken?: string },
): void {
  res.cookies.set(
    ORCH_ACCESS_COOKIE,
    tokens.accessToken,
    orchAccessCookieOptions(),
  );
  if (tokens.refreshToken) {
    res.cookies.set(
      ORCH_REFRESH_COOKIE,
      tokens.refreshToken,
      orchRefreshCookieOptions(),
    );
  }
}