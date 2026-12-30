import {
  clearFinCookieOptions,
  finAccessCookieOptions,
  finCpAccessCookieOptions,
  finCpRefreshCookieOptions,
  finRefreshCookieOptions,
  FIN_ACCESS_COOKIE,
  FIN_CP_ACCESS_COOKIE,
  FIN_CP_REFRESH_COOKIE,
  FIN_REFRESH_COOKIE,
} from "./fin-bff-cookies";
import {
  controlPlaneApiUrl,
  finApiUrl,
  readFinBffTokens,
} from "./fin-bff-server";
import { parseFinStaffCookiesFromUpstreamHeaders } from "./fin-bff-upstream-cookies";

export type RefreshUpstreamResult =
  | {
      ok: true;
      accessToken: string;
      refreshToken?: string;
      cpAccessToken?: string;
      cpRefreshToken?: string;
    }
  | { ok: false; status?: number };

/** Server-only: rotate Finance staff tokens using the httpOnly refresh cookie. */
export async function refreshFinanceTokensFromCookies(): Promise<RefreshUpstreamResult> {
  const { refreshToken } = await readFinBffTokens();
  if (!refreshToken) return { ok: false };
  const upstream = await fetch(finApiUrl("/api/auth/refresh"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `${FIN_REFRESH_COOKIE}=${refreshToken}`,
    },
  });
  if (!upstream.ok) return { ok: false, status: upstream.status };
  const fromCookies = parseFinStaffCookiesFromUpstreamHeaders(upstream.headers);
  const accessToken = fromCookies.accessToken;
  if (!accessToken) return { ok: false };
  return {
    ok: true,
    accessToken,
    refreshToken: fromCookies.refreshToken,
    cpAccessToken: fromCookies.cpAccessToken,
    cpRefreshToken: fromCookies.cpRefreshToken,
  };
}

/** Server-only: rotate CP proxy tokens (Orchestrator JWT). */
export async function refreshFinanceCpTokensFromCookies(): Promise<{
  ok: true;
  accessToken: string;
  refreshToken?: string;
} | { ok: false; status?: number }> {
  const { cpRefreshToken } = await readFinBffTokens();
  if (!cpRefreshToken) return { ok: false };
  const upstream = await fetch(controlPlaneApiUrl("/auth/token/refresh"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken: cpRefreshToken }),
  });
  if (!upstream.ok) return { ok: false, status: upstream.status };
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

export function applyCpRefreshedTokensToResponse(
  res: import("next/server").NextResponse,
  tokens: { accessToken: string; refreshToken?: string },
): void {
  res.cookies.set(
    FIN_CP_ACCESS_COOKIE,
    tokens.accessToken,
    finCpAccessCookieOptions(),
  );
  if (tokens.refreshToken) {
    res.cookies.set(
      FIN_CP_REFRESH_COOKIE,
      tokens.refreshToken,
      finCpRefreshCookieOptions(),
    );
  }
}

export function applyRefreshedTokensToResponse(
  res: import("next/server").NextResponse,
  tokens: {
    accessToken: string;
    refreshToken?: string;
    cpAccessToken?: string;
    cpRefreshToken?: string;
  },
): void {
  res.cookies.set(
    FIN_ACCESS_COOKIE,
    tokens.accessToken,
    finAccessCookieOptions(),
  );
  if (tokens.refreshToken) {
    res.cookies.set(
      FIN_REFRESH_COOKIE,
      tokens.refreshToken,
      finRefreshCookieOptions(),
    );
  }
  if (tokens.cpAccessToken) {
    res.cookies.set(
      FIN_CP_ACCESS_COOKIE,
      tokens.cpAccessToken,
      finCpAccessCookieOptions(),
    );
  }
  if (tokens.cpRefreshToken) {
    res.cookies.set(
      FIN_CP_REFRESH_COOKIE,
      tokens.cpRefreshToken,
      finCpRefreshCookieOptions(),
    );
  }
}

export function clearAllFinanceBffCookies(res: import("next/server").NextResponse): void {
  const cleared = clearFinCookieOptions();
  for (const name of [
    FIN_ACCESS_COOKIE,
    FIN_REFRESH_COOKIE,
    FIN_CP_ACCESS_COOKIE,
    FIN_CP_REFRESH_COOKIE,
  ]) {
    res.cookies.set(name, "", { ...cleared, maxAge: 0 });
  }
}