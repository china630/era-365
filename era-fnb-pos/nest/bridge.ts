import type { Response } from "express";
import { describeRouteError } from "@/lib/api-utils";
import { guardPinOutletDataForRequest } from "@/lib/pin-outlet-data-guard";
import { getSatelliteSession } from "@/lib/session";
import { expressCookieReader, expressHeaderReader, runWithSatelliteTenant } from "@era/satellite-kit";

type StaffRequest = {
  originalUrl?: string;
  url?: string;
  method?: string;
  params?: Record<string, string>;
  body?: unknown;
  headers?: Record<string, unknown>;
  get?: (name: string) => string | undefined;
  __fnbSession?: Awaited<ReturnType<typeof getSatelliteSession>>;
};

export async function enterFnbStaff(req: StaffRequest, res: Response): Promise<boolean> {
  try {
    const session = await getSatelliteSession({
      cookies: expressCookieReader(req),
      headers: expressHeaderReader(req),
    });
    if (!session?.organizationId?.trim()) {
      res.status(401).json({ error: "Unauthorized" });
      return false;
    }
    req.__fnbSession = session;
    const organizationId = session.organizationId?.trim();
    if (session.pin === true && organizationId) {
      const blocked = await runWithSatelliteTenant({ organizationId }, async () =>
        guardPinOutletDataForRequest(req, session, res),
      );
      if (blocked) return false;
    }
    return true;
  } catch (err) {
    await sendRouteError(res, err);
    return false;
  }
}

export async function fnbNestSession(req: StaffRequest) {
  return req.__fnbSession ?? null;
}

export function runWithFnbTenant<T>(
  session: { organizationId?: string } | null,
  fn: () => Promise<T>,
): Promise<T> {
  const organizationId = session?.organizationId?.trim();
  if (!organizationId) {
    throw new Error("Unauthorized");
  }
  return runWithSatelliteTenant({ organizationId }, async () => await fn());
}

export async function runWithStaffTenantIfPresent<T>(req: StaffRequest, fn: () => Promise<T>): Promise<T> {
  const session = await getSatelliteSession({
    cookies: expressCookieReader(req),
    headers: expressHeaderReader(req),
  });
  if (session?.organizationId?.trim()) {
    return runWithFnbTenant(session, fn);
  }
  return fn();
}

import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { assertPinSessionCurrentOutlet } from "@/lib/manager-queue-session";
import { assertPinSessionOutletAccess, sessionResolvedOutletId } from "@/lib/outlet-session-scope";

/** PIN sessions: resolve outlet and enforce assignment. Password sessions: optional outlet cookie only (no 400). */
export async function requireOutletScopeForSession(
  session: SatelliteStaffSessionPayload,
  httpReq: StaffRequest,
  httpRes: { status: (n: number) => unknown },
  sendJson: (res: unknown, body: unknown, status?: number) => unknown,
): Promise<string | null> {
  const outletId = sessionResolvedOutletId(session, nestOutletId(httpReq));
  if (session.pin === true) {
    if (!outletId) {
      sendJson(httpRes, { error: "OUTLET_REQUIRED" }, 400);
      return null;
    }
    const denied = await assertPinSessionOutletAccess(session, outletId);
    if (denied) {
      sendJson(httpRes, { error: denied.error }, denied.status);
      return null;
    }
    return outletId;
  }
  return outletId ?? null;
}

/** Call on outlet-scoped data reads/mutations when an outlet id is known (PIN assignment check). */
export async function denyPinTicketOutlet(
  session: SatelliteStaffSessionPayload | null | undefined,
  ticket: { outletId: string } | null | undefined,
  httpRes: { status: (n: number) => unknown },
  sendJson: (res: unknown, body: unknown, status?: number) => unknown,
): Promise<boolean> {
  if (!ticket) return false;
  return denyPinOutletAccess(session, ticket.outletId, httpRes, sendJson);
}

export async function denyPinOutletAccess(
  session: SatelliteStaffSessionPayload | null | undefined,
  outletId: string | null | undefined,
  httpRes: { status: (n: number) => unknown },
  sendJson: (res: unknown, body: unknown, status?: number) => unknown,
): Promise<boolean> {
  if (!session || session.pin !== true || !outletId?.trim()) return false;
  const denied = await assertPinSessionOutletAccess(session, outletId.trim());
  if (denied) {
    sendJson(httpRes, { error: denied.error }, denied.status);
    return true;
  }
  return false;
}

/** PIN sessions must match the session's current outlet, not only staff assignment. */
export function denyPinSessionCurrentOutlet(
  session: SatelliteStaffSessionPayload | null | undefined,
  outletId: string | null | undefined,
  httpRes: { status: (n: number) => unknown },
  sendJson: (res: unknown, body: unknown, status?: number) => unknown,
): boolean {
  if (!session || session.pin !== true || !outletId?.trim()) return false;
  const denied = assertPinSessionCurrentOutlet(session, outletId.trim());
  if (denied) {
    sendJson(httpRes, { error: denied.error, code: "OUTLET_MISMATCH" }, denied.status);
    return true;
  }
  return false;
}

export function nestOutletId(req: StaffRequest): string | undefined {
  const header = nestHeader(req, "cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    if (!trimmed.startsWith("era_fb_outlet_id=")) continue;
    const value = decodeURIComponent(trimmed.slice("era_fb_outlet_id=".length)).trim();
    return value || undefined;
  }
  return undefined;
}

export function nestHeader(req: StaffRequest, name: string): string | null {
  const incoming = req.get?.(name);
  if (incoming) return incoming;
  if (name.toLowerCase() === "x-era-organization-id") {
    const fromSession = req.__fnbSession?.organizationId?.trim();
    if (fromSession) return fromSession;
  }
  const value = req.headers?.[name.toLowerCase()] ?? req.headers?.[name];
  if (Array.isArray(value)) return value[0] == null ? null : String(value[0]);
  return value == null ? null : String(value);
}

export function nestQuery(): URLSearchParams {
  return new URLSearchParams();
}

export function rejectMissingAgency(): boolean {
  return false;
}

export async function readNestForm(): Promise<FormData> {
  throw new TypeError("multipart is not mounted on this Nest edge yet");
}

export function sendJson(res: Response, data: unknown, status = 200): void {
  res.status(status).json(data);
}

/** Next cookie maxAge is seconds. Express maxAge is milliseconds. */
export function cookieSeconds(
  res: Response,
  name: string,
  value: string,
  maxAgeSeconds: number,
  opts?: { httpOnly?: boolean; secure?: boolean },
): void {
  res.cookie(name, value, {
    httpOnly: opts?.httpOnly !== false,
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeSeconds * 1000,
    secure: opts?.secure,
  });
}

export function sendBytes(res: Response, body: Buffer, headers: Record<string, string>, status = 200): void {
  for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
  res.status(status).send(body);
}

export async function sendRouteError(res: Response, err: unknown): Promise<void> {
  const described = describeRouteError(err);
  if (res.headersSent) return;
  res.status(described.status).json(described.body);
}
