export const DEFAULT_PUBLIC_API_PREFIXES = [
  "/api/auth/login",
  "/api/auth/sso/exchange",
  "/api/health",
  "/api/events/dispatch",
  "/api/locale",
  "/api/internal",
  "/api/integration/staff-provision",
  "/api/public/platform-links",
];

/** Page paths reachable without authentication (locale toggle, FAQ on login). */
export const DEFAULT_PUBLIC_PAGE_PREFIXES = ["/login", "/sso/callback", "/help"];

/** Full-bleed public pages — no app chrome (matches Finance `app/layout.tsx` bare shell). */
export const DEFAULT_BARE_PUBLIC_PAGE_PREFIXES = [
  "/login",
  "/sso/callback",
  "/help",
  "/register",
  "/register-org",
  "/pricing",
  "/terms",
  "/partner",
];

export const ERA_PATHNAME_HEADER = "x-era-pathname";
/** HTTP method stamped by the kit middleware; read by the billing gate in `readSatelliteStaffSession`. */
export const ERA_METHOD_HEADER = "x-era-method";

export function isBarePublicWebPath(
  pathname: string,
  extraPrefixes: string[] = [],
): boolean {
  const prefixes = [...DEFAULT_BARE_PUBLIC_PAGE_PREFIXES, ...extraPrefixes];
  return prefixes.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

/** Client copies of the method header never survive: set from `method`, else dropped. */
export function eraPathnameRequestHeaders(
  source: Headers,
  pathname: string,
  method?: string,
): Headers {
  const next = new Headers(source);
  next.set(ERA_PATHNAME_HEADER, pathname);
  if (method) next.set(ERA_METHOD_HEADER, method.toUpperCase());
  else next.delete(ERA_METHOD_HEADER);
  return next;
}

export function isPublicApiPath(
  pathname: string,
  extraPrefixes: string[] = [],
): boolean {
  const prefixes = [...DEFAULT_PUBLIC_API_PREFIXES, ...extraPrefixes];
  return prefixes.some((p) => pathname.startsWith(p));
}

export type CookieReader = {
  get(name: string): { value: string } | undefined;
};

export type HeaderReader = {
  get(name: string): string | null;
};

const LEGACY_STAFF_SESSION_COOKIES = ["era_session"] as const;

export function getBearerOrCookieToken(
  cookies: CookieReader,
  headers: HeaderReader,
  cookieName: string,
  legacyCookieNames: readonly string[] = LEGACY_STAFF_SESSION_COOKIES,
): string | undefined {
  const cookie = cookies.get(cookieName)?.value;
  if (cookie) return cookie;
  for (const legacy of legacyCookieNames) {
    if (legacy === cookieName) continue;
    const legacyVal = cookies.get(legacy)?.value;
    if (legacyVal) return legacyVal;
  }
  const auth = headers.get("authorization");
  if (auth?.startsWith("Bearer ")) return auth.slice(7);
  const rawCookie = headers.get("cookie");
  if (rawCookie) {
    const parts = rawCookie.split(";").map((p) => p.trim());
    const names = [cookieName, ...legacyCookieNames];
    for (const part of parts) {
      const eq = part.indexOf("=");
      if (eq <= 0) continue;
      const name = part.slice(0, eq);
      if (!names.includes(name)) continue;
      const val = part.slice(eq + 1);
      if (val) {
        try {
          return decodeURIComponent(val);
        } catch {
          return val;
        }
      }
    }
  }
  return undefined;
}
