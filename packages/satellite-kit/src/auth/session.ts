import { SignJWT, jwtVerify, type JWTPayload } from "jose";
import { randomUUID } from "crypto";
import { cachedSecret } from "../secrets/read";
import { resolveStaffSessionAccessCookieName } from "./satellite-staff-cookie-names";

export type SatelliteSessionPayload = {
  sub: string;
  login: string;
  role: string;
  fullName: string;
  /** User email when known (SSO + local login); used for platform super-admin gates. */
  email?: string;
  organizationId?: string;
  /** All mapped satellite roles (includes primary `role`). */
  roles?: string[];
  isOwner?: boolean;
  /** Finance membership role before satellite mapping. */
  financeRole?: string;
  /** Domain permission codes (industry satellite RBAC; optional). */
  permissions?: string[];
  /** Orchestrator-driven invalidation (password reset / force change). */
  sessionVersion?: number;
  /** Per-login session id — revoked on logout without bumping global sessionVersion. */
  sid?: string;
  /** F&B / retail PIN clock sessions — never get OrgOwner bypass. */
  pin?: boolean;
  /** Bound outlet for PIN / device sessions (F&B Kafe). */
  outletId?: string;
};

function sessionKey(): Uint8Array {
  let secret = "";
  try {
    secret = cachedSecret("AUTH_JWT_SECRET");
  } catch {
    secret = "";
  }
  if (!secret || secret.length < 16) {
    throw new Error("AUTH_JWT_SECRET must be set (min 16 chars)");
  }
  return new TextEncoder().encode(secret);
}

export function authCookieName(): string {
  return resolveStaffSessionAccessCookieName();
}

export async function signSatelliteSession(
  payload: SatelliteSessionPayload,
): Promise<string> {
  const claims: Record<string, unknown> = {
    login: payload.login,
    role: payload.role,
    fullName: payload.fullName,
  };
  if (payload.email) claims.email = payload.email;
  if (payload.organizationId) claims.organizationId = payload.organizationId;
  if (payload.roles?.length) claims.roles = payload.roles;
  if (payload.isOwner != null) claims.isOwner = payload.isOwner;
  if (payload.financeRole) claims.financeRole = payload.financeRole;
  // Include empty [] so satellites can treat array-as-SoT vs missing claim (fail-closed).
  if (Array.isArray(payload.permissions)) {
    claims.permissions = payload.permissions;
  }
  if (payload.sessionVersion != null) {
    claims.sessionVersion = payload.sessionVersion;
  }
  if (payload.pin === true) claims.pin = true;
  if (payload.outletId) claims.outletId = payload.outletId;

  const sid = payload.sid?.trim() || randomUUID();
  claims.sid = sid;
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setJti(sid)
    .setIssuedAt()
    .setExpirationTime("8h")
    .sign(sessionKey());
}

function sessionPayloadFromJwt(payload: JWTPayload): SatelliteSessionPayload {
  const sub = payload.sub;
  if (!sub || typeof sub !== "string") throw new Error("Invalid token subject");
  const rolesRaw = payload.roles;
  const roles = Array.isArray(rolesRaw)
    ? rolesRaw.map(String)
    : undefined;
  const permissionsRaw = payload.permissions;
  const permissions = Array.isArray(permissionsRaw)
    ? permissionsRaw.map(String)
    : undefined;
  const sid =
    (typeof payload.jti === "string" && payload.jti.trim()) ||
    (typeof payload.sid === "string" && payload.sid.trim()) ||
    undefined;
  return {
    sub,
    sid,
    login: String(payload.login ?? ""),
    role: String(payload.role ?? ""),
    fullName: String(payload.fullName ?? ""),
    email: payload.email ? String(payload.email) : undefined,
    organizationId: payload.organizationId
      ? String(payload.organizationId)
      : undefined,
    roles,
    isOwner: payload.isOwner === true,
    financeRole: payload.financeRole
      ? String(payload.financeRole)
      : undefined,
    permissions,
    sessionVersion:
      typeof payload.sessionVersion === "number"
        ? payload.sessionVersion
        : undefined,
    pin: payload.pin === true,
    outletId: payload.outletId ? String(payload.outletId) : undefined,
  };
}

export async function verifySatelliteSession(
  token: string,
): Promise<SatelliteSessionPayload> {
  const { payload } = await jwtVerify(token, sessionKey());
  if (payload.typ === "refresh") {
    throw new Error("Refresh token cannot be used as access token");
  }
  return sessionPayloadFromJwt(payload);
}

/** Staff access JWT only — rejects agency/buyer/guest contour actor claims. */
export async function verifyStaffAccessSession(
  token: string,
): Promise<SatelliteSessionPayload> {
  const { payload } = await jwtVerify(token, sessionKey());
  if (payload.typ === "refresh") {
    throw new Error("Refresh token cannot be used as access token");
  }
  if (typeof payload.actor === "string" && payload.actor.length > 0) {
    throw new Error("External contour token");
  }
  return sessionPayloadFromJwt(payload);
}
