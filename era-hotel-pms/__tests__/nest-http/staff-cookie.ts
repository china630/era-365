import { authCookieName } from "@era/satellite-kit";

/** Cookie header value for ApiAccessGuard staff-credential probes (matches `sat-bff-config` / mock kit). */
export function staffCookieHeader(accessToken = "staff"): string {
  return `${authCookieName()}=${accessToken}`;
}