import { NextResponse } from "next/server";
import {
  clearAllFinanceBffCookies,
} from "../../../../lib/fin-bff-refresh-upstream";
import {
  FIN_ACCESS_COOKIE,
  FIN_REFRESH_COOKIE,
} from "../../../../lib/fin-bff-cookies";
import { finApiUrl, readFinBffTokens } from "../../../../lib/fin-bff-server";

export async function POST() {
  const { accessToken, refreshToken } = await readFinBffTokens();
  try {
    const cookieParts: string[] = [];
    if (accessToken) {
      cookieParts.push(`${FIN_ACCESS_COOKIE}=${accessToken}`);
    }
    if (refreshToken) {
      cookieParts.push(`${FIN_REFRESH_COOKIE}=${refreshToken}`);
    }
    await fetch(finApiUrl("/api/auth/logout"), {
      method: "POST",
      headers: cookieParts.length
        ? { Cookie: cookieParts.join("; ") }
        : undefined,
    });
  } catch {
    /* best-effort upstream logout */
  }
  const res = NextResponse.json({ ok: true });
  clearAllFinanceBffCookies(res);
  return res;
}