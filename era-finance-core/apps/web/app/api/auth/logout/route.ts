import { NextResponse } from "next/server";
import {
  clearAllFinanceBffCookies,
} from "../../../../lib/fin-bff-refresh-upstream";
import { finApiUrl, readFinBffTokens } from "../../../../lib/fin-bff-server";

export async function POST() {
  const { accessToken } = await readFinBffTokens();
  if (accessToken) {
    try {
      await fetch(finApiUrl("/api/auth/logout"), {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
      });
    } catch {
      /* best-effort upstream logout */
    }
  }
  const res = NextResponse.json({ ok: true });
  clearAllFinanceBffCookies(res);
  return res;
}