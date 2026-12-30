import type { Response } from "express";
import { handleRouteError, getSessionTokenFromRequest } from "@/lib/api-utils";
import { resolveCustomerSession } from "@/lib/customer-session";
import { runWithSatelliteTenant } from "@era/satellite-kit";
import { runWithNestHttp } from "@/lib/nest-http-context";

export { runWithNestHttp };

type StaffRequest = {
  originalUrl?: string;
  url?: string;
  method?: string;
  params?: Record<string, string>;
  body?: unknown;
  headers?: Record<string, unknown>;
  get?: (name: string) => string | undefined;
};

export async function enterDboStaff(): Promise<boolean> {
  return true;
}

export async function dboNestSession(): Promise<null> {
  return null;
}

export function runWithDboTenant<T>(
  organizationId: string | null | undefined,
  fn: () => Promise<T>,
): Promise<T> {
  const org = organizationId?.trim();
  if (!org) throw new Error("Unauthorized");
  return runWithSatelliteTenant({ organizationId: org }, async () => await fn());
}

async function loadDboCustomerSession(req: StaffRequest) {
  const token = await getSessionTokenFromRequest();
  if (!token) return null;
  return resolveCustomerSession(token);
}

/**
 * Customer Nest routes: bind ALS from the signed customer session when present;
 * public auth routes may enter tenant inside the handler (enterDboTenant).
 */
export async function withDboCustomerHttp<T>(
  req: StaffRequest,
  fn: () => Promise<T>,
): Promise<T> {
  return runWithNestHttp(req, async () => {
    const session = await loadDboCustomerSession(req);
    const org = session?.organizationId?.trim();
    if (org) {
      return runWithDboTenant(org, fn);
    }
    return fn();
  });
}

/** Kit refresh / optional session bind only — must not swallow missing-org DB work on protected routes. */
export async function runWithStaffTenantIfPresent<T>(req: StaffRequest, fn: () => Promise<T>): Promise<T> {
  return withDboCustomerHttp(req, fn);
}

export function nestHeader(req: StaffRequest, name: string): string | null {
  const incoming = req.get?.(name);
  if (incoming) return incoming;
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

export function sendBytes(res: Response, body: Buffer, headers: Record<string, string>, status = 200): void {
  for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
  res.status(status).send(body);
}

export async function sendRouteError(res: Response, err: unknown): Promise<void> {
  const next = handleRouteError(err);
  res.status(next.status).json(await next.json());
}

export async function sendWebResponse(res: Response, next: globalThis.Response): Promise<void> {
  const bytes = Buffer.from(await next.arrayBuffer());
  const cookies = typeof next.headers.getSetCookie === "function" ? next.headers.getSetCookie() : [];
  next.headers.forEach((value, key) => {
    if (key === "transfer-encoding" || key === "content-length" || key === "set-cookie") return;
    res.setHeader(key, value);
  });
  if (cookies.length) res.setHeader("set-cookie", cookies);
  res.status(next.status).send(bytes);
}