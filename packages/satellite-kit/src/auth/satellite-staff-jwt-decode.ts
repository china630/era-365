import { verifySatelliteSession } from "./session";

export function decodeSatelliteStaffJwtPayload(
  token: string,
): Record<string, unknown> | null {
  const segment = token.split(".")[1];
  if (!segment) return null;
  try {
    const b64 = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const json = Buffer.from(padded, "base64").toString("utf8");
    const payload = JSON.parse(json) as unknown;
    return payload && typeof payload === "object"
      ? (payload as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export async function sessionUserFromVerifiedSatelliteAccessToken(
  accessToken: string,
): Promise<{
  id: string;
  email: string;
  organizationId: string | null;
  role: string | null;
  login: string | null;
  fullName: string | null;
  isOwner: boolean;
  permissions: string[];
} | null> {
  try {
    const payload = await verifySatelliteSession(accessToken);
    return {
      id: payload.sub,
      email: payload.email ?? "",
      organizationId: payload.organizationId ?? null,
      role: payload.role ?? null,
      login: payload.login ?? null,
      fullName: payload.fullName ?? null,
      isOwner: payload.isOwner === true,
      permissions: payload.permissions ?? [],
    };
  } catch {
    return null;
  }
}

export function sessionUserFromSatelliteAccessToken(accessToken: string): {
  id: string;
  email: string;
  organizationId: string | null;
  role: string | null;
  login: string | null;
  fullName: string | null;
  isOwner: boolean;
  permissions: string[];
} | null {
  const payload = decodeSatelliteStaffJwtPayload(accessToken);
  if (!payload) return null;
  const sub = payload.sub;
  if (typeof sub !== "string" || !sub) return null;
  return {
    id: sub,
    email: typeof payload.email === "string" ? payload.email : "",
    organizationId:
      typeof payload.organizationId === "string" ? payload.organizationId : null,
    role: typeof payload.role === "string" ? payload.role : null,
    login: typeof payload.login === "string" ? payload.login : null,
    fullName: typeof payload.fullName === "string" ? payload.fullName : null,
    isOwner: payload.isOwner === true,
    permissions: Array.isArray(payload.permissions)
      ? payload.permissions.map(String)
      : [],
  };
}

export function satelliteAccessExpiresAtMs(accessToken: string): number | null {
  const payload = decodeSatelliteStaffJwtPayload(accessToken);
  return typeof payload?.exp === "number" ? payload.exp * 1000 : null;
}

/** Reject protocol-relative open redirects (`//evil.com`). */
export function assertSafeStaffAuthRedirectPath(
  next: string | null | undefined,
): string | null {
  if (!next?.trim()) return null;
  const trimmed = next.trim();
  if (trimmed.startsWith("//")) return null;
  if (!trimmed.startsWith("/") || trimmed.startsWith("/\\")) return null;
  return trimmed;
}