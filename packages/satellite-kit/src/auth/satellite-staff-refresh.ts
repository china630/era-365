import { SignJWT, jwtVerify } from "jose";
import { randomUUID } from "crypto";
import { cachedSecret } from "../secrets/read";

export type SatelliteRefreshPayload = {
  sub: string;
  organizationId: string | null;
  sessionVersion: number;
  sid?: string;
};

function refreshKey(): Uint8Array {
  let secret = "";
  try {
    secret =
      process.env.AUTH_REFRESH_SECRET?.trim() ||
      cachedSecret("AUTH_JWT_SECRET");
  } catch {
    secret = "";
  }
  if (!secret || secret.length < 16) {
    throw new Error("AUTH_JWT_SECRET must be set (min 16 chars)");
  }
  return new TextEncoder().encode(secret);
}

export async function signSatelliteRefreshToken(
  payload: SatelliteRefreshPayload,
): Promise<string> {
  const sid = payload.sid?.trim() || randomUUID();
  return new SignJWT({
    typ: "refresh",
    organizationId: payload.organizationId,
    sessionVersion: payload.sessionVersion,
    sid,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setJti(sid)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(refreshKey());
}

export async function verifySatelliteRefreshToken(
  token: string,
): Promise<SatelliteRefreshPayload & { typ: "refresh" }> {
  const { payload } = await jwtVerify(token, refreshKey());
  const sub = payload.sub;
  if (!sub || typeof sub !== "string") throw new Error("Invalid refresh subject");
  if (payload.typ !== "refresh") throw new Error("Invalid refresh typ");
  const sessionVersion =
    typeof payload.sessionVersion === "number" ? payload.sessionVersion : 0;
  const organizationId =
    typeof payload.organizationId === "string"
      ? payload.organizationId
      : payload.organizationId === null
        ? null
        : null;
  const sid =
    (typeof payload.jti === "string" && payload.jti.trim()) || undefined;
  return {
    typ: "refresh",
    sub,
    organizationId,
    sessionVersion,
    sid,
  };
}

export function assertLiveSessionVersion(
  liveVersion: number | null | undefined,
  tokenVersion: number | null | undefined,
): void {
  const live = liveVersion ?? 0;
  const token = tokenVersion ?? 0;
  if (live !== token) {
    throw new Error("Session revoked");
  }
}