import type { Request } from "express";
import { staffSessionCookieName } from "@era/contracts";
import {
  FINANCE_STAFF_ACCESS_COOKIE,
  FINANCE_STAFF_REFRESH_COOKIE,
} from "./auth-staff-cookies";

const REFRESH_EXT_COOKIE = "refresh_token_ext";
const LEGACY_REFRESH_COOKIE = "refresh_token";

const STAFF_COOKIE =
  process.env.FINANCE_AUTH_COOKIE_NAME?.trim() ||
  staffSessionCookieName("finance_core");

export function financeStaffBearerFromRequest(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice("Bearer ".length).trim();
    return token || undefined;
  }
  return undefined;
}

export function financeStaffAccessTokenFromRequest(
  req: Request,
): string | undefined {
  const bearer = financeStaffBearerFromRequest(req);
  if (bearer) return bearer;
  const cookies = req.cookies as Record<string, string | undefined> | undefined;
  return (
    cookies?.[FINANCE_STAFF_ACCESS_COOKIE]?.trim() ||
    cookies?.[STAFF_COOKIE]?.trim() ||
    undefined
  );
}

export function financeStaffRefreshTokenFromRequest(
  req: Request,
): string | undefined {
  const cookies = req.cookies as Record<string, string | undefined> | undefined;
  return (
    cookies?.[FINANCE_STAFF_REFRESH_COOKIE]?.trim() ||
    cookies?.[LEGACY_REFRESH_COOKIE]?.trim() ||
    undefined
  );
}

export function financeExtensionRefreshTokenFromRequest(
  req: Request,
): string | undefined {
  const cookies = req.cookies as Record<string, string | undefined> | undefined;
  return cookies?.[REFRESH_EXT_COOKIE]?.trim() || undefined;
}