import type { KitHeaderSource } from "../http/kit-call";

/** Legacy mobile / desktop clients that need JWT material in JSON (not browser staff forms). */
export function wantsStaffLoginTokenInBody(
  headers: Headers | KitHeaderSource | undefined,
  body?: unknown,
): boolean {
  const get = (name: string): string | null => {
    if (!headers) return null;
    if (headers instanceof Headers) return headers.get(name);
    if (typeof (headers as KitHeaderSource).get === "function") {
      return (headers as KitHeaderSource).get(name) ?? null;
    }
    return null;
  };
  const mode = get("sec-fetch-mode")?.toLowerCase();
  const ua = (get("user-agent") ?? "").toLowerCase();
  const isBrowserStaffForm =
    ua.includes("mozilla") || mode === "navigate" || mode === "same-origin";
  if (isBrowserStaffForm) {
    return false;
  }
  if (get("x-era-standalone-auth") === "1") return true;
  if (
    ua.includes("era-lab-connector") ||
    ua.includes("okhttp") ||
    ua.includes("expo") ||
    ua.includes("reactnative")
  ) {
    return true;
  }
  if (body && typeof body === "object" && body !== null && "login" in body) {
    return !isBrowserStaffForm;
  }
  const accept = get("accept") ?? "";
  if (
    accept.includes("application/json") &&
    !ua.includes("mozilla") &&
    mode !== "cors"
  ) {
    return true;
  }
  return false;
}

/** Standalone / lab / nurse clients that may need legacy `era_session` cookies. */
export function wantsLabLegacyStaffSessionCookies(
  headers: Headers | KitHeaderSource | undefined,
): boolean {
  return wantsStaffLoginTokenInBody(headers);
}