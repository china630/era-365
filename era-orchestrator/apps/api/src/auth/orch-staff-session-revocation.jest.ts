/**
 * Jest stub for staff session revocation (avoids loading jose ESM from satellite-kit).
 * Mirrors sid/raw-token behaviour used by AuthService logout tests.
 */

const revokedSids = new Set<string>();
const revokedRawTokens = new Set<string>();
let redisUnavailableForRefresh = false;

function decodeJwtPayload(token: string): Record<string, unknown> {
  const segment = token.split(".")[1];
  if (!segment) return {};
  const b64 = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  return JSON.parse(Buffer.from(padded, "base64").toString("utf8")) as Record<
    string,
    unknown
  >;
}

function sessionSidFromToken(token: string): string | undefined {
  const payload = decodeJwtPayload(token);
  const sid = payload.sid;
  const jti = payload.jti;
  if (typeof sid === "string" && sid.trim()) return sid.trim();
  if (typeof jti === "string" && jti.trim()) return jti.trim();
  return undefined;
}

export class StaffSessionRevocationRedisUnavailableError extends Error {
  name = "StaffSessionRevocationRedisUnavailableError";
}

export async function revokeStaffSessionTokens(input: {
  accessToken?: string | null;
  refreshToken?: string | null;
}): Promise<void> {
  for (const raw of [input.accessToken, input.refreshToken]) {
    if (!raw?.trim()) continue;
    const sid = sessionSidFromToken(raw.trim());
    if (sid) revokedSids.add(sid);
    else revokedRawTokens.add(raw.trim());
  }
}

export async function isStaffSessionSidRevoked(
  sid: string | undefined | null,
  options?: { forRefresh?: boolean },
): Promise<boolean> {
  if (options?.forRefresh && redisUnavailableForRefresh) {
    throw new StaffSessionRevocationRedisUnavailableError();
  }
  const id = sid?.trim();
  return id ? revokedSids.has(id) : false;
}

export async function isStaffSessionRawTokenRevoked(
  rawToken: string,
  options?: { forRefresh?: boolean },
): Promise<boolean> {
  if (options?.forRefresh && redisUnavailableForRefresh) {
    throw new StaffSessionRevocationRedisUnavailableError();
  }
  const sid = sessionSidFromToken(rawToken.trim());
  if (sid) return revokedSids.has(sid);
  return revokedRawTokens.has(rawToken.trim());
}

export async function isStaffBearerTokenRevoked(
  rawToken: string,
  options?: { forRefresh?: boolean },
): Promise<boolean> {
  return isStaffSessionRawTokenRevoked(rawToken, options);
}

export async function ensureStaffSessionRevocationRedisReadyForRefresh(): Promise<void> {
  if (redisUnavailableForRefresh) {
    throw new StaffSessionRevocationRedisUnavailableError();
  }
}

export function clearStaffSessionRevocationsForTests(): void {
  revokedSids.clear();
  revokedRawTokens.clear();
  redisUnavailableForRefresh = false;
}

/** Test-only: simulate Redis outage on refresh paths. */
export function __setStaffSessionRevocationRedisUnavailableForTests(
  value: boolean,
): void {
  redisUnavailableForRefresh = value;
}