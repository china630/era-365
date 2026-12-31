import type { Request } from "express";
import { staffSessionCookieName } from "@era/contracts";

export const ORCH_STAFF_ACCESS_COOKIE = staffSessionCookieName("orchestrator");
export const ORCH_STAFF_REFRESH_COOKIE = "era_orchestrator_refresh";

function readCookieFromHeader(
  cookieHeader: string | undefined,
  name: string,
): string | undefined {
  if (!cookieHeader?.trim()) return undefined;
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    if (!trimmed.startsWith(`${name}=`)) continue;
    const value = trimmed.slice(name.length + 1);
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }
  return undefined;
}

export function orchStaffBearerFromRequest(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice("Bearer ".length).trim();
    return token || undefined;
  }
  return undefined;
}

export function orchStaffAccessTokenFromRequest(req: Request): string | undefined {
  const bearer = orchStaffBearerFromRequest(req);
  if (bearer) return bearer;
  const cookies = req.cookies as Record<string, string | undefined> | undefined;
  return (
    cookies?.[ORCH_STAFF_ACCESS_COOKIE]?.trim() ||
    readCookieFromHeader(req.headers.cookie, ORCH_STAFF_ACCESS_COOKIE)?.trim() ||
    undefined
  );
}

export function orchStaffRefreshTokenFromRequest(req: Request): string | undefined {
  const cookies = req.cookies as Record<string, string | undefined> | undefined;
  return (
    cookies?.[ORCH_STAFF_REFRESH_COOKIE]?.trim() ||
    readCookieFromHeader(req.headers.cookie, ORCH_STAFF_REFRESH_COOKIE)?.trim() ||
    undefined
  );
}