/**
 * Edge/client-safe platform super-admin helpers (no Node fs/crypto).
 * Bootstrap password generation lives in `./platform-super-admin-bootstrap`
 * (server/scripts only — do not import that from Next client bundles).
 */

const DEFAULT_EMAILS = ["shirinov.chingiz@gmail.com"] as const;

function isProductionRuntime(): boolean {
  const node = process.env.NODE_ENV?.trim().toLowerCase();
  const era = process.env.ERA_ENV?.trim().toLowerCase();
  return node === "production" || era === "production";
}

/** Parse `PLATFORM_SUPER_ADMIN_EMAILS` (comma/semicolon/space separated). */
export function platformSuperAdminEmails(): readonly string[] {
  const raw = process.env.PLATFORM_SUPER_ADMIN_EMAILS?.trim();
  if (!raw) {
    // SEC-SSO-04: never ship production with baked-in PSA allowlist
    if (isProductionRuntime()) return [];
    return DEFAULT_EMAILS;
  }
  const parsed = [
    ...new Set(
      raw
        .split(/[,;\s]+/)
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e.includes("@")),
    ),
  ];
  if (parsed.length > 0) return parsed;
  if (isProductionRuntime()) return [];
  return DEFAULT_EMAILS;
}

export function isPlatformSuperAdminUser(user: {
  email?: string | null;
  login: string;
}): boolean {
  const allowed = platformSuperAdminEmails();
  if (allowed.length === 0) return false;
  const email = user.email?.trim().toLowerCase();
  if (email && allowed.includes(email)) return true;
  const login = user.login.trim().toLowerCase();
  return allowed.includes(login);
}
