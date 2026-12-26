import { NextResponse } from "next/server";
import { readOrchBffTokens } from "../../../../lib/orch-bff-server";

function decodePayload(token: string): Record<string, unknown> | null {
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

export async function GET() {
  const { accessToken } = await readOrchBffTokens();
  if (!accessToken) {
    return NextResponse.json({ accessToken: null, user: null });
  }
  const payload = decodePayload(accessToken);
  return NextResponse.json({
    accessToken,
    user: payload
      ? {
          id: payload.sub,
          email: payload.email,
          organizationId: payload.organizationId ?? null,
          role: payload.role ?? null,
          isSuperAdmin: payload.isSuperAdmin === true,
          isOwner: payload.isOwner === true,
          permissions: Array.isArray(payload.permissions) ? payload.permissions : [],
        }
      : null,
  });
}