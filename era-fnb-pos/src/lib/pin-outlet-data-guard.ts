import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import {
  assertPinSessionOutletAccess,
  sessionResolvedOutletId,
} from "@/lib/outlet-session-scope";

type GuardJsonResponse = {
  status: (code: number) => GuardJsonResponse;
  json: (body: unknown) => unknown;
};

function readOutletCookie(req: GuardRequest): string | undefined {
  const header = req.get?.("cookie") ?? (req.headers?.cookie as string | undefined);
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    if (!trimmed.startsWith("era_fb_outlet_id=")) continue;
    const value = decodeURIComponent(trimmed.slice("era_fb_outlet_id=".length)).trim();
    return value || undefined;
  }
  return undefined;
}

type GuardRequest = {
  method?: string;
  originalUrl?: string;
  url?: string;
  params?: Record<string, string>;
  query?: Record<string, unknown>;
  body?: unknown;
  __fnbSession?: SatelliteStaffSessionPayload;
  get?: (name: string) => string | undefined;
  headers?: Record<string, unknown>;
};

/** Paths where PIN staff operate on outlet-scoped floor data (cookie/query/body outlet). */
const OUTLET_DATA_PREFIXES = [
  "/api/halls",
  "/api/menu",
  "/api/tables",
  "/api/kds",
  "/api/labor/clock",
  "/api/reports/",
  "/api/shifts",
  "/api/stream/outlet/",
  "/api/dashboard/",
  "/api/checks/",
  "/api/tickets",
  "/api/sales",
  "/api/catalog/",
  "/api/print-jobs",
  "/api/offline/",
  "/api/reservations",
] as const;

/**
 * Routes without an outlet dimension in the model; PIN sessions may call without outlet cookie.
 * Covered by scripts/__tests__/check-pin-outlet-central-guard.spec.mjs.
 */
export const PIN_OUTLET_GUARD_DOCUMENTED_EXEMPTIONS = [
  {
    prefix: "/api/delivery-inbox",
    reason: "Organization-wide delivery inbox; model has no outlet column (§27.5).",
  },
  {
    prefix: "/api/banquets",
    reason: "Hotel PMS active banquets list; org-scoped read without outlet filter.",
  },
  {
    prefix: "/api/in-house",
    reason: "Hotel in-house guest list; org-scoped read without outlet filter.",
  },
  {
    prefix: "/api/crm/guests",
    reason: "CRM guest phone search proxy; org-scoped without outlet dimension.",
  },
  {
    prefix: "/api/fiscal/devices",
    reason: "Fiscal/bank device catalog for pay flow; optional outlet code query only.",
  },
] as const;

/** PIN may call without outlet binding (auth, roster admin, internal). */
const PIN_GUARD_EXEMPT_PREFIXES = [
  "/api/auth/",
  "/api/internal/",
  "/api/labor/roster",
  "/api/labor/staff-outlets",
  "/api/labor/outlets/",
  "/api/outlets",
  "/api/admin/",
  "/api/desktop/",
  "/api/fnb/desktop/",
  "/api/billing/",
  "/api/edition",
  "/api/events/",
  "/api/import",
  "/api/webhooks/",
  "/api/integration/",
] as const;

export const PIN_OUTLET_DATA_ROUTE_PREFIXES = [...OUTLET_DATA_PREFIXES] as const;

function requestPath(req: GuardRequest): string {
  const raw = req.originalUrl ?? req.url ?? "";
  return raw.split("?")[0] ?? "";
}

function isExempt(path: string): boolean {
  return PIN_GUARD_EXEMPT_PREFIXES.some((p) => path.startsWith(p));
}

function isDocumentedExempt(path: string): boolean {
  return PIN_OUTLET_GUARD_DOCUMENTED_EXEMPTIONS.some((e) => path.startsWith(e.prefix));
}

function ticketIdFromPath(path: string): string | null {
  const m = path.match(/^\/api\/tickets\/([^/]+)/);
  if (!m?.[1]) return null;
  if (m[1] === "room-service" || m[1] === "void-empty") return null;
  return decodeURIComponent(m[1]);
}

function shiftIdFromPath(path: string): string | null {
  const m = path.match(/^\/api\/shifts\/([^/]+)/);
  if (!m?.[1] || m[1] === "open") return null;
  return decodeURIComponent(m[1]);
}

function reservationIdOpenTicket(path: string): string | null {
  const m = path.match(/^\/api\/reservations\/([^/]+)\/open-ticket/);
  return m?.[1] ? decodeURIComponent(m[1]) : null;
}

function streamOutletIdFromPath(path: string): string | null {
  const m = path.match(/^\/api\/stream\/outlet\/([^/]+)/);
  return m?.[1] ? decodeURIComponent(m[1]) : null;
}

function queryParamFromRequest(req: GuardRequest, name: string): string | undefined {
  const direct = req.query?.[name];
  if (typeof direct === "string" && direct.trim()) return direct.trim();
  if (Array.isArray(direct)) {
    const first = direct.find((v) => typeof v === "string" && v.trim());
    if (typeof first === "string") return first.trim();
  }
  const raw = req.originalUrl ?? req.url ?? "";
  const qIdx = raw.indexOf("?");
  if (qIdx < 0) return undefined;
  const value = new URLSearchParams(raw.slice(qIdx + 1)).get(name)?.trim();
  return value || undefined;
}

function bodyOutletId(req: GuardRequest): string | undefined {
  const body = req.body;
  if (!body || typeof body !== "object") return undefined;
  const record = body as Record<string, unknown>;
  if (typeof record.outletId === "string" && record.outletId.trim()) {
    return record.outletId.trim();
  }
  return undefined;
}

function offlineReplayTicketIds(req: GuardRequest): string[] {
  const body = req.body;
  if (!body || typeof body !== "object") return [];
  const actions = (body as { actions?: unknown }).actions;
  if (!Array.isArray(actions)) return [];
  const ids: string[] = [];
  for (const action of actions) {
    if (!action || typeof action !== "object") continue;
    const ticketId = (action as { ticketId?: unknown }).ticketId;
    if (typeof ticketId === "string" && ticketId.trim()) ids.push(ticketId.trim());
  }
  return ids;
}

async function denyOutlet(
  session: SatelliteStaffSessionPayload,
  outletId: string,
  httpRes: GuardJsonResponse,
): Promise<boolean> {
  const denied = await assertPinSessionOutletAccess(session, outletId);
  if (denied) {
    httpRes.status(denied.status).json({ error: denied.error });
    return true;
  }
  return false;
}

async function denyTicketIds(
  session: SatelliteStaffSessionPayload,
  ticketIds: string[],
  httpRes: GuardJsonResponse,
): Promise<boolean> {
  for (const ticketId of ticketIds) {
    const ticket = await prisma.ticket.findFirst({
      where: { id: ticketId },
      select: { outletId: true },
    });
    if (ticket && (await denyOutlet(session, ticket.outletId, httpRes))) return true;
  }
  return false;
}

/**
 * Central §27.5 enforcement for PIN sessions on outlet/ticket data routes.
 * Returns true when the request must stop (response already sent).
 */
export async function guardPinOutletDataForRequest(
  req: GuardRequest,
  session: SatelliteStaffSessionPayload,
  httpRes: GuardJsonResponse,
): Promise<boolean> {
  if (session.pin !== true) return false;
  const path = requestPath(req);
  if (isExempt(path) || isDocumentedExempt(path)) return false;

  if (path.startsWith("/api/offline/replay")) {
    const replayTickets = offlineReplayTicketIds(req);
    if (replayTickets.length > 0) {
      return denyTicketIds(session, replayTickets, httpRes);
    }
  }

  const ticketId = ticketIdFromPath(path);
  if (ticketId) {
    const ticket = await prisma.ticket.findFirst({
      where: { id: ticketId },
      select: { outletId: true },
    });
    if (ticket && (await denyOutlet(session, ticket.outletId, httpRes))) return true;
    const queryOutlet = queryParamFromRequest(req, "outletId");
    if (queryOutlet && (await denyOutlet(session, queryOutlet, httpRes))) return true;
    return false;
  }

  const shiftId = shiftIdFromPath(path);
  if (shiftId) {
    const shift = await prisma.posShift.findFirst({
      where: { id: shiftId },
      select: { outletId: true },
    });
    if (shift && (await denyOutlet(session, shift.outletId, httpRes))) return true;
    return false;
  }

  const reservationId = reservationIdOpenTicket(path);
  if (reservationId) {
    const row = await prisma.tableReservation.findFirst({
      where: { id: reservationId },
      select: { table: { select: { outletId: true } } },
    });
    const outletId = row?.table.outletId;
    if (outletId && (await denyOutlet(session, outletId, httpRes))) return true;
    return false;
  }

  if (!OUTLET_DATA_PREFIXES.some((p) => path.startsWith(p))) {
    return false;
  }

  const queryOutlet = queryParamFromRequest(req, "outletId");
  if (queryOutlet && (await denyOutlet(session, queryOutlet, httpRes))) return true;

  const streamOutlet = streamOutletIdFromPath(path);
  if (streamOutlet && (await denyOutlet(session, streamOutlet, httpRes))) return true;

  const bodyOutlet = bodyOutletId(req);
  if (bodyOutlet && (await denyOutlet(session, bodyOutlet, httpRes))) return true;

  const outletId = sessionResolvedOutletId(session, readOutletCookie(req));
  if (!outletId) {
    httpRes.status(400).json({ error: "OUTLET_REQUIRED" });
    return true;
  }
  return denyOutlet(session, outletId, httpRes);
}

/** Documented exempt routes for static coverage (admin/setup, session bootstrap). */
export const PIN_OUTLET_GUARD_EXEMPT_PATH_PREFIXES = [...PIN_GUARD_EXEMPT_PREFIXES];

/** Primary outlet for PIN-scoped reads when the handler returns org-wide rows. */
export function pinGuardSessionOutletId(
  session: SatelliteStaffSessionPayload,
  cookieOutletId?: string,
): string | null {
  return sessionResolvedOutletId(session, cookieOutletId);
}