import { NextRequest, NextResponse } from "next/server";

function decodePayload(token: string): Record<string, unknown> | null {
  const segment = token.split(".")[1];
  if (!segment) return null;
  try {
    const b64 = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const json = Buffer.from(padded, "base64").toString("utf8");
    const payload = JSON.parse(json) as unknown;
    return payload && typeof payload === "object" ? (payload as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/**
 * Shell plan slot. Claims only — display, not an authorization decision.
 * The shell-parity gate replaces this response with the fixture edition.
 */
export async function GET(req: NextRequest) {
  const header = req.headers.get("authorization") ?? "";
  const token = header.replace(/^Bearer\s+/i, "");
  const payload = token ? decodePayload(token) : null;
  return NextResponse.json({
    email: text(payload?.email),
    organizationName: text(payload?.organizationName),
    edition: text(payload?.edition),
    isSuperAdmin: payload?.isSuperAdmin === true,
  });
}
