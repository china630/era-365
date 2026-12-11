import { createHmac, timingSafeEqual } from "crypto";
import { getSecret } from "../secrets/read";

export type GuestIdentityTokenPayload = {
  globalPersonId: string;
  expiresAt: number;
};

let ssoFallbackWarned = false;

export function buildGuestIdentityPayload(
  globalPersonId: string,
  expiresAt: number,
): string {
  return `${globalPersonId}|${expiresAt}`;
}

function isProductionGuest(): boolean {
  const node = process.env.NODE_ENV?.trim().toLowerCase();
  const era = process.env.ERA_ENV?.trim().toLowerCase();
  return node === "production" || era === "production";
}

/**
 * `ERA_GUEST_IDENTITY_ACCEPT_SSO`:
 * - `1` / `true` / `yes` — verify also accepts `ERA_SSO_SHARED_SECRET`
 * - `until:<ISO date>` — accept that secret only while `now` is at or before the instant
 * - unset / `0` / `false` — current secret only
 *
 * This is an explicit transition window, not a production signing fallback.
 */
export function guestIdentityAcceptsSsoPrevious(now = new Date()): boolean {
  const raw = process.env.ERA_GUEST_IDENTITY_ACCEPT_SSO?.trim().toLowerCase() ?? "";
  if (!raw || raw === "0" || raw === "false" || raw === "off" || raw === "no") return false;
  if (raw === "1" || raw === "true" || raw === "yes" || raw === "on") return true;
  if (raw.startsWith("until:")) {
    const until = Date.parse(raw.slice("until:".length).trim());
    if (!Number.isFinite(until)) return false;
    return now.getTime() <= until;
  }
  return false;
}

/** Current guest QR material from the managed store. The identity alias is non-production only. */
function dedicatedSecret(): string | undefined {
  let qr = "";
  try {
    qr = getSecret("ERA_GUEST_QR_SECRET").trim();
  } catch {
    qr = "";
  }
  if (qr) return qr;
  if (!isProductionGuest()) {
    const identity = process.env.ERA_GUEST_IDENTITY_SECRET?.trim();
    if (identity) return identity;
  }
  return undefined;
}

function ssoSecret(): string | undefined {
  const value = process.env.ERA_SSO_SHARED_SECRET?.trim();
  return value || undefined;
}

/**
 * Key used to sign new tokens. Production requires the dedicated guest key
 * and does not borrow ERA_SSO_SHARED_SECRET.
 */
export function guestIdentitySigningSecret(explicit?: string): string {
  if (explicit?.trim()) return explicit.trim();
  const dedicated = dedicatedSecret();
  if (dedicated) return dedicated;
  if (isProductionGuest()) {
    throw new Error("ERA_GUEST_QR_SECRET is required in production");
  }
  const sso = ssoSecret();
  if (!sso) {
    throw new Error("ERA_GUEST_QR_SECRET is required");
  }
  if (!ssoFallbackWarned) {
    ssoFallbackWarned = true;
    // eslint-disable-next-line no-console
    console.warn(
      "[guest-identity] ERA_GUEST_QR_SECRET is unset; signing with ERA_SSO_SHARED_SECRET outside production",
    );
  }
  return sso;
}

/** Current secret, then the SSO secret while the transition window is open. */
export function guestIdentityVerifySecrets(explicit?: string, now = new Date()): string[] {
  if (explicit?.trim()) return [explicit.trim()];
  const secrets: string[] = [];
  const dedicated = dedicatedSecret();
  const sso = ssoSecret();
  if (dedicated) secrets.push(dedicated);
  else if (!isProductionGuest() && sso) secrets.push(sso);
  if (guestIdentityAcceptsSsoPrevious(now) && sso && !secrets.includes(sso)) {
    secrets.push(sso);
  }
  return secrets;
}

function hmacHex(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export function signGuestIdentityToken(
  globalPersonId: string,
  expiresAt: number,
  secret?: string,
): string {
  const key = guestIdentitySigningSecret(secret);
  const payload = buildGuestIdentityPayload(globalPersonId, expiresAt);
  const encoded = Buffer.from(payload, "utf8").toString("base64url");
  return `${encoded}.${hmacHex(payload, key)}`;
}

export function defaultGuestIdentityExpiresAt(ttlSeconds = 86400 * 30): number {
  return Math.floor(Date.now() / 1000) + ttlSeconds;
}

function payloadMatches(token: string, secret: string): GuestIdentityTokenPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  let payload: string;
  try {
    payload = Buffer.from(encoded, "base64url").toString("utf8");
  } catch {
    return null;
  }
  const expected = hmacHex(payload, secret);
  try {
    const a = Buffer.from(sig, "hex");
    const b = Buffer.from(expected, "hex");
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  const [globalPersonId, expiresAtStr] = payload.split("|");
  const expiresAt = Number(expiresAtStr);
  if (!globalPersonId || !Number.isFinite(expiresAt)) return null;
  if (expiresAt < Math.floor(Date.now() / 1000)) return null;
  return { globalPersonId, expiresAt };
}

export function verifyGuestIdentityToken(
  token: string,
  secret?: string,
  now = new Date(),
): GuestIdentityTokenPayload | null {
  const secrets = guestIdentityVerifySecrets(secret, now);
  for (const key of secrets) {
    const matched = payloadMatches(token, key);
    if (matched) return matched;
  }
  return null;
}

/** Same dedicated key as guestIdentitySigningSecret, or null when production has none. */
export function resolveGuestQrSecret(explicit?: string): string | null {
  if (explicit?.trim()) return explicit.trim();
  const dedicated = dedicatedSecret();
  if (dedicated) return dedicated;
  if (isProductionGuest()) return null;
  return ssoSecret() ?? null;
}
