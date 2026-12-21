import { hasLocalePrefix, stripLocalePrefix } from "./site/locale-path";

const BARE_PUBLIC_PREFIXES = [
  "/login",
  "/sso/callback",
  "/help",
  "/register",
  "/register-org",
  "/pricing",
  "/calc",
  "/calculator",
  "/satellites",
  "/industries",
  "/demo",
  "/contact",
  "/terms",
  "/privacy",
  "/status",
  "/partners",
  "/partner",
  "/kafe",
] as const;

/** Guest marketing + auth pages render without the logged-in app shell. */
export function isBarePublicWebPath(pathname: string): boolean {
  const bare = stripLocalePrefix(pathname);
  if (bare === "/" || bare === "") return true;
  if (
    BARE_PUBLIC_PREFIXES.some((p) => bare === p || bare.startsWith(`${p}/`))
  ) {
    return true;
  }
  // Unknown `/{locale}/…` URLs are public 404s, not cabinet pages.
  return hasLocalePrefix(pathname);
}
