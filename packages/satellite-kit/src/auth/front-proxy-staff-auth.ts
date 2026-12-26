/**
 * Staff unified-auth BFF paths are served by Next.js, not Nest (see ADR unified-auth §3.1).
 * Agency / buyer / guest contours stay on Nest.
 */

const STAFF_BFF_EXACT = new Set([
  "/api/auth/login",
  "/api/auth/logout",
  "/api/auth/refresh",
  "/api/auth/session",
  "/api/auth/me",
  "/api/auth/sso/exchange",
  "/api/auth/switch-organization",
]);

const NEST_AUTH_PREFIX_DENY = [
  "/api/auth/agency",
  "/api/auth/agency-",
  "/api/auth/buyer",
  "/api/auth/guest",
  "/api/auth/portal",
  "/api/auth/session/refresh-permissions",
];

export function isSatelliteStaffAuthBffPath(pathname: string): boolean {
  const path = pathname.split("?")[0];
  if (!path.startsWith("/api/auth")) return false;
  for (const deny of NEST_AUTH_PREFIX_DENY) {
    if (path === deny || path.startsWith(deny)) return false;
  }
  if (STAFF_BFF_EXACT.has(path)) return true;
  return false;
}

export function satelliteFrontOriginForPath(
  pathname: string,
  nextOrigin: string,
  nestOrigin: string,
): string {
  if (isSatelliteStaffAuthBffPath(pathname)) return nextOrigin;
  const path = pathname.split("?")[0];
  if (path === "/api" || path.startsWith("/api/")) return nestOrigin;
  return nextOrigin;
}