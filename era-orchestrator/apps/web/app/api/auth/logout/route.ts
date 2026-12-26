import { NextResponse } from "next/server";
import {
  clearOrchCookieOptions,
  ORCH_ACCESS_COOKIE,
  ORCH_REFRESH_COOKIE,
} from "../../../../lib/orch-bff-cookies";

export async function POST() {
  const cleared = clearOrchCookieOptions();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ORCH_ACCESS_COOKIE, "", { ...cleared, maxAge: 0 });
  res.cookies.set(ORCH_REFRESH_COOKIE, "", { ...cleared, maxAge: 0 });
  return res;
}