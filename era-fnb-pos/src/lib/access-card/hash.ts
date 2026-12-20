import { createHmac, timingSafeEqual } from "crypto";
import { getSecret } from "@era/satellite-kit/secrets";

function pepper(): string {
  const dedicated = process.env.FNB_ACCESS_CARD_PEPPER?.trim();
  if (dedicated && dedicated.length >= 16) return dedicated;
  const jwt = getSecret("AUTH_JWT_SECRET");
  if (!jwt || jwt.length < 16) {
    throw new Error("AUTH_JWT_SECRET must be set (min 16 chars)");
  }
  return jwt;
}

/** Deterministic HMAC so the same card looks up in one org. Never reversible to the track. */
export function hashAccessCard(organizationId: string, canonical: string): string {
  return createHmac("sha256", pepper())
    .update(`fnb-access-card:${organizationId}:${canonical}`)
    .digest("hex");
}

export function accessCardHashEquals(stored: string, candidate: string): boolean {
  const a = Buffer.from(stored, "hex");
  const b = Buffer.from(candidate, "hex");
  if (a.length !== b.length || a.length === 0) return false;
  return timingSafeEqual(a, b);
}
