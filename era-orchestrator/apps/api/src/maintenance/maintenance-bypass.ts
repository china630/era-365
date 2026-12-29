import { createHmac, timingSafeEqual } from "node:crypto";
import {
  MAINTENANCE_BYPASS_COOKIE_NAME,
  MAINTENANCE_BYPASS_TTL_SECONDS,
} from "@era/contracts";

export function maintenanceBypassSecret(): string {
  const dedicated = process.env.MAINTENANCE_BYPASS_SECRET?.trim() ?? "";
  if (process.env.NODE_ENV === "production") {
    return dedicated;
  }
  return dedicated || process.env.ERA_SSO_SHARED_SECRET?.trim() || "";
}

export type MaintenanceBypassPayload = {
  userId: string;
  exp: number;
};

function signPayload(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export function mintMaintenanceBypassCookieValue(
  userId: string,
  nowSec = Math.floor(Date.now() / 1000),
  secret = maintenanceBypassSecret(),
): string | null {
  if (!secret) return null;
  const exp = nowSec + MAINTENANCE_BYPASS_TTL_SECONDS;
  const payload = `${userId}|${exp}`;
  const sig = signPayload(payload, secret);
  return `${payload}.${sig}`;
}

export function parseMaintenanceBypassCookie(
  raw: string | undefined,
  nowSec = Math.floor(Date.now() / 1000),
  secret = maintenanceBypassSecret(),
): MaintenanceBypassPayload | null {
  if (!raw?.trim() || !secret) return null;
  const value = raw.trim();
  const dot = value.lastIndexOf(".");
  if (dot <= 0) return null;
  const payload = value.slice(0, dot);
  const sig = value.slice(dot + 1);
  const expected = signPayload(payload, secret);
  const a = Buffer.from(sig, "hex");
  const b = Buffer.from(expected, "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const [userId, expRaw] = payload.split("|");
  const exp = Number.parseInt(expRaw ?? "", 10);
  if (!userId || !Number.isFinite(exp) || exp < nowSec) return null;
  return { userId, exp };
}

export function maintenanceBypassCookieHeader(
  value: string,
): { name: string; value: string; maxAge: number } {
  return {
    name: MAINTENANCE_BYPASS_COOKIE_NAME,
    value,
    maxAge: MAINTENANCE_BYPASS_TTL_SECONDS,
  };
}