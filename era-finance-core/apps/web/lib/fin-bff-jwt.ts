export function decodeJwtPayload(token: string): Record<string, unknown> | null {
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

export function sessionUserFromAccessToken(accessToken: string): {
  id: string;
  email: string;
  organizationId: string | null;
  role: string | null;
  isSuperAdmin: boolean;
  isOwner: boolean;
  permissions: string[];
} | null {
  const payload = decodeJwtPayload(accessToken);
  if (!payload) return null;
  const exp = payload.exp;
  if (typeof exp === "number" && exp * 1000 <= Date.now()) {
    return null;
  }
  const sub = payload.sub;
  if (typeof sub !== "string" || !sub) return null;
  return {
    id: sub,
    email: typeof payload.email === "string" ? payload.email : "",
    organizationId:
      typeof payload.organizationId === "string" ? payload.organizationId : null,
    role: typeof payload.role === "string" ? payload.role : null,
    isSuperAdmin: payload.isSuperAdmin === true,
    isOwner: payload.isOwner === true,
    permissions: Array.isArray(payload.permissions)
      ? payload.permissions.map(String)
      : [],
  };
}

export function accessExpiresAtMs(accessToken: string): number | null {
  const payload = decodeJwtPayload(accessToken);
  return typeof payload?.exp === "number" ? payload.exp * 1000 : null;
}