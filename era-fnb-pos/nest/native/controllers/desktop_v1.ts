/** F&B Windows desktop device API (milestone 2.0). */
import { Controller, Get, HttpCode, Param, Patch, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { runWithSatelliteTenant } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { requestOrganizationId } from "@/lib/request-organization";
import { getFnbSettingsBundle } from "@/lib/fnb-settings";
import { getSatelliteSession } from "@/lib/session";
import { applyDesktopOp, catalogForDevice, floorForDevice } from "@/lib/services/fnb-desktop-ops.service";
import { desktopDayClose, desktopShiftSnapshot } from "@/lib/services/fnb-desktop-shift.service";
import { buildShiftXReport } from "@/lib/shift-x-report";
import { sessionHasFnbPermission } from "@/lib/auth/permission-check";
import {
  desktopClosedChecks,
  desktopFiscalRoute,
  desktopInHouse,
  desktopPaymentMethods,
} from "@/lib/services/fnb-desktop-pay.service";
import { ensureClientOp } from "@/lib/client-op";
import { getFnbSetting } from "@/lib/fnb-settings";
import {
  authenticateDesktopStaffPin,
  listDesktopStaffForManager,
  verifyDesktopManagerPin,
} from "@/lib/desktop-staff-auth.service";
import { assertDesktopPinStaffSession } from "@/lib/desktop-staff-session-guard";
import { hasStaffOutletAccess } from "@/lib/staff-outlet-access.service";
import { ensurePinClockInForStaff } from "@/lib/pin-clock-in";
import { assertPinLoginQuota } from "@/lib/fnb-quota";
import { pinStaffRosterIdFromSession } from "@/lib/outlet-session-scope";
import {
  authenticateStaffAccessCard,
  authenticateStaffAccessCardAndPin,
  bindAccessCardToStaff,
  revokeAccessCardFromStaff,
} from "@/lib/access-card/service";
import { isCardAndPinMode } from "@/lib/staff-auth-mode";
import { mintStaffPinSession } from "@/lib/staff-pin-session";
import { recordFbAudit } from "@/lib/satellite-audit";
import { denyUnlessAnyPermission } from "@/lib/auth/require";
import { ROSTER_WRITE } from "@/lib/auth/read-permission-sets";
import { signSatelliteSession } from "@era/satellite-kit";
import { resolveFnbEdition } from "@/lib/auth/ensure-system-fnb-roles";
import { claimQueuedRelayPrintJobs } from "@/lib/print-job-relay.service";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";
import { effectiveRolePermissions, pinRoleToCode } from "@/lib/auth/permissions";
import { findPinRoleByCode } from "@/lib/fnb-roles";
import { ensureFnbSystemRoles } from "@/lib/fnb-auth.service";
import {
  approveDevice,
  buildPolicy,
  hashSecret,
  heartbeatDevice,
  publicDevice,
  publicPrinter,
  readRegisterStatus,
  registerDevice,
  revokeDevice,
  validatePrinter,
  validateKitchenRoute,
  publicKitchenRoute,
  type DeviceRow,
  type DesktopProfile,
  type PrinterRow,
} from "@/lib/services/fnb-desktop.service";
import {
  enterFnbStaff,
  fnbNestSession,
  nestHeader,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

function bearer(req: Request): string {
  const raw = nestHeader(req, "authorization") ?? "";
  return raw.toLowerCase().startsWith("bearer ") ? raw.slice(7).trim() : "";
}

function asDevice(row: {
  id: string;
  organizationId: string;
  outletId: string | null;
  installId: string;
  name: string;
  profile: string;
  status: string;
  tokenHash: string | null;
  tokenPending: string | null;
  claimSecretHash: string | null;
  tokenDeliveredAt: Date | null;
  appVersion: string | null;
  hostname: string | null;
  lastSeenAt: Date | null;
  lastError: string | null;
  outboxDepth: number;
  revokedAt: Date | null;
}): DeviceRow {
  return {
    ...row,
    profile: row.profile as DesktopProfile,
    status: row.status as DeviceRow["status"],
  };
}

async function saveDevice(row: DeviceRow): Promise<DeviceRow> {
  const saved = await prisma.fnbDesktopDevice.update({
    where: { id: row.id },
    data: {
      name: row.name,
      outletId: row.outletId,
      profile: row.profile,
      status: row.status,
      tokenHash: row.tokenHash,
      tokenPending: row.tokenPending,
      claimSecretHash: row.claimSecretHash,
      tokenDeliveredAt: row.tokenDeliveredAt,
      appVersion: row.appVersion,
      hostname: row.hostname,
      lastSeenAt: row.lastSeenAt,
      lastError: row.lastError,
      outboxDepth: row.outboxDepth,
      revokedAt: row.revokedAt,
    },
  });
  return asDevice(saved);
}

function bodyOf(req: Request): Record<string, unknown> {
  return req.body && typeof req.body === "object" ? (req.body as Record<string, unknown>) : {};
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

async function staffSession(req: Request) {
  const staffToken = nestHeader(req, "x-fnb-staff") ?? "";
  if (!staffToken) return null;
  return getSatelliteSession({
    cookies: { get: () => undefined },
    headers: { get: (name) => (name.toLowerCase() === "authorization" ? `Bearer ${staffToken}` : null) },
  });
}

async function listDesktopKdsLines(row: DeviceRow) {
  const lines = await prisma.ticketLine.findMany({
    where: {
      organizationId: row.organizationId,
      kitchenStatus: { in: ["FIRED", "IN_PREP", "DONE"] },
      servedAt: null,
      ticket: row.outletId ? { outletId: row.outletId } : undefined,
    },
    include: { ticket: { include: { table: true } }, menuItem: { select: { station: true } } },
    orderBy: { ticket: { openedAt: "asc" } },
    take: 100,
  });
  return lines.map((line) => ({
    lineId: line.id,
    ticketId: line.ticketId,
    tableCode: line.ticket.table?.code ?? "",
    description: line.description,
    qty: line.qty,
    station: line.menuItem?.station ?? "MAIN",
    kitchenStatus: line.kitchenStatus,
    firedAt: line.ticket.openedAt.toISOString(),
  }));
}

@Controller()
export class DesktopV1Controller {
  @Post("api/fnb/desktop/v1/register")
  @HttpCode(200)
  async register(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    if (!(await enterFnbStaff(req, res))) return;
    try {
      const session = await fnbNestSession(req);
      await runWithFnbTenant(session, async () => {
        const organizationId = requestOrganizationId();
        const body = bodyOf(req);
        const installId = str(body.installId).trim();
        const outletId = str(body.outletId).trim() || null;
        const existing = installId
          ? await prisma.fnbDesktopDevice.findFirst({ where: { organizationId, installId } })
          : null;
        const outletExists = outletId
          ? Boolean(await prisma.outlet.findFirst({ where: { id: outletId, organizationId }, select: { id: true } }))
          : true;
        const result = await registerDevice({
          organizationId,
          installId,
          name: str(body.name),
          outletId,
          hostname: str(body.hostname) || null,
          appVersion: str(body.appVersion) || null,
          now: new Date(),
          outletExists,
          existing: existing ? asDevice(existing) : null,
          create: async (row) => {
            const created = await prisma.fnbDesktopDevice.create({
              data: {
                organizationId,
                outletId: row.outletId,
                installId: row.installId,
                name: row.name,
                profile: row.profile,
                status: row.status,
                claimSecretHash: row.claimSecretHash,
                appVersion: row.appVersion,
                hostname: row.hostname,
              },
            });
            return asDevice(created);
          },
          save: saveDevice,
        });
        if (!result.ok) return sendJson(res, result.body, result.status);
        return sendJson(res, result.body);
      });
    } catch (err) {
      await sendRouteError(res, err);
    }
  }

  @Get("api/fnb/desktop/v1/register/:id")
  @HttpCode(200)
  async status(@Param("id") id: string, @Req() req: Request, @Res({ passthrough: false }) res: Response) {
    if (!(await enterFnbStaff(req, res))) return;
    try {
      const session = await fnbNestSession(req);
      await runWithFnbTenant(session, async () => {
        const organizationId = requestOrganizationId();
        const found = await prisma.fnbDesktopDevice.findFirst({ where: { id, organizationId } });
        const result = await readRegisterStatus({
          row: found ? asDevice(found) : null,
          claim: nestHeader(req, "x-fnb-claim") ?? "",
          now: new Date(),
          save: saveDevice,
        });
        if (!result.ok) return sendJson(res, result.body, result.status);
        return sendJson(res, result.body);
      });
    } catch (err) {
      await sendRouteError(res, err);
    }
  }

  @Post("api/fnb/desktop/v1/heartbeat")
  @HttpCode(200)
  async heartbeat(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.withDevice(req, res, async (row) => {
      const body = bodyOf(req);
      const result = await heartbeatDevice({
        row,
        appVersion: str(body.appVersion) || undefined,
        lastError: str(body.lastError) || undefined,
        outboxDepth: typeof body.outboxDepth === "number" ? body.outboxDepth : undefined,
        now: new Date(),
        save: saveDevice,
      });
      if (!result.ok) return sendJson(res, result.body, result.status);
      return sendJson(res, result.body);
    });
  }

  @Get("api/fnb/desktop/v1/policy")
  @HttpCode(200)
  async policy(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.withDevice(req, res, async (row) => {
      if (row.status !== "ACTIVE") {
        return sendJson(res, { error: "Device is not approved", code: "NOT_APPROVED" }, 403);
      }
      const organizationId = row.organizationId;
      const printers = await prisma.fnbPrinter.findMany({
        where: { organizationId, ...(row.outletId ? { outletId: row.outletId } : {}) },
      });
      const outlet = row.outletId
        ? await prisma.outlet.findFirst({ where: { id: row.outletId, organizationId }, select: { name: true } })
        : null;
      const settings = await getFnbSettingsBundle({ org: organizationId, outlet: row.outletId });
      const binding = await prisma.fnbPrinterBinding.findUnique({ where: { deviceId: row.id } });
      const routes = row.outletId
        ? await prisma.fnbPrintRoute.findMany({ where: { organizationId, outletId: row.outletId } })
        : [];
      const policy = buildPolicy({
        row,
        outletName: outlet?.name ?? "",
        printers: printers as PrinterRow[],
        switches: {
          "payments.bankRefFieldsEnabled": settings["payments.bankRefFieldsEnabled"],
          "payments.bankSlipReconcileMode": settings["payments.bankSlipReconcileMode"],
          "fiscal.cashlessEntryMode": settings["fiscal.cashlessEntryMode"],
          "payments.allowedSplitCombos": String(settings["payments.allowedSplitCombos"]),
        },
        now: new Date(),
        fiscalRoute: await desktopFiscalRoute(organizationId),
        paymentMethods: await desktopPaymentMethods(organizationId),
        kitchenRoutes: routes.map((route) => publicKitchenRoute(route)),
      });
      return sendJson(res, {
        ...policy,
        printerBinding: binding
          ? { printerId: binding.printerId, windowsPrinterName: binding.windowsPrinterName }
          : null,
      });
    });
  }

  @Get("api/fnb/desktop/v1/catalog")
  @HttpCode(200)
  async catalog(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.withDevice(req, res, async (row) => {
      if (row.status !== "ACTIVE") {
        return sendJson(res, { error: "Device is not approved", code: "NOT_APPROVED" }, 403);
      }
      return sendJson(res, await catalogForDevice(row.organizationId, row.outletId));
    });
  }

  @Get("api/fnb/desktop/v1/floor")
  @HttpCode(200)
  async floor(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.withDevice(req, res, async (row) => {
      if (row.status !== "ACTIVE") {
        return sendJson(res, { error: "Device is not approved", code: "NOT_APPROVED" }, 403);
      }
      return sendJson(res, await floorForDevice(row.organizationId, row.outletId));
    });
  }

  @Get("api/fnb/desktop/v1/staff/session")
  @HttpCode(200)
  async staffSessionInfo(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.withDevice(req, res, async (row) => {
      const session = await staffSession(req);
      const denied = await assertDesktopPinStaffSession(row, session);
      if (denied) return sendJson(res, { error: denied.error, code: denied.code }, denied.status);
      const rosterId = session ? await pinStaffRosterIdFromSession(session) : null;
      return sendJson(res, {
        user: {
          id: rosterId ?? session!.sub,
          login: session!.login,
          fullName: session!.fullName,
          role: session!.role,
          permissions: session!.permissions ?? [],
        },
      });
    });
  }

  @Get("api/fnb/desktop/v1/staff")
  @HttpCode(200)
  async staff(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.withDevice(req, res, async (row) => {
      const session = await staffSession(req);
      const legacyEnabled = await getFnbSetting("desktop.legacyStaffApiEnabled", {
        org: row.organizationId,
        outlet: row.outletId,
      });
      if (!session) {
        if (!legacyEnabled) {
          return sendJson(res, { error: "Staff session required", code: "STAFF_REQUIRED" }, 401);
        }
        if (!row.outletId) {
          return sendJson(res, { error: "Outlet is required", code: "TERMINAL_NO_OUTLET" }, 400);
        }
        const staff = await listDesktopStaffForManager(row.organizationId, row.outletId);
        return sendJson(res, { staff });
      }
      const denied = await assertDesktopPinStaffSession(row, session);
      if (denied) return sendJson(res, { error: denied.error, code: denied.code }, denied.status);
      const rosterDenied = denyUnlessAnyPermission(
        {
          login: session!.login ?? "",
          role: session!.role ?? "",
          permissions: session!.permissions,
          isOwner: session!.isOwner,
          pin: session!.pin,
        },
        ROSTER_WRITE,
      );
      if (rosterDenied) return sendJson(res, rosterDenied.body, rosterDenied.status);
      if (!row.outletId) {
        return sendJson(res, { error: "Outlet is required", code: "TERMINAL_NO_OUTLET" }, 400);
      }
      const staff = await listDesktopStaffForManager(row.organizationId, row.outletId);
      return sendJson(res, { staff });
    });
  }

  @Post("api/fnb/desktop/v1/pin")
  @HttpCode(200)
  async pin(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.withDevice(req, res, async (row) => {
      const legacyEnabled = await getFnbSetting("desktop.legacyStaffApiEnabled", {
        org: row.organizationId,
        outlet: row.outletId,
      });
      const ip =
        nestHeader(req, "x-forwarded-for")?.split(",")[0]?.trim() ||
        nestHeader(req, "x-real-ip") ||
        "unknown";
      const result = await authenticateDesktopStaffPin({
        organizationId: row.organizationId,
        deviceOutletId: row.outletId,
        body: bodyOf(req),
        clientIp: ip,
        legacyStaffIdPinEnabled: legacyEnabled,
        auditRequest: { headers: { get: (name) => nestHeader(req, name) } },
      });
      if (!result.ok) return sendJson(res, { error: result.error }, result.status);
      return sendJson(res, { token: result.token, user: result.user });
    });
  }

  @Post("api/fnb/desktop/v1/pin/verify-manager")
  @HttpCode(200)
  async verifyManagerPin(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.withDevice(req, res, async (row) => {
      const legacyEnabled = await getFnbSetting("desktop.legacyStaffApiEnabled", {
        org: row.organizationId,
        outlet: row.outletId,
      });
      const ip =
        nestHeader(req, "x-forwarded-for")?.split(",")[0]?.trim() ||
        nestHeader(req, "x-real-ip") ||
        "unknown";
      const result = await verifyDesktopManagerPin({
        organizationId: row.organizationId,
        deviceOutletId: row.outletId,
        body: bodyOf(req),
        clientIp: ip,
        legacyStaffIdPinEnabled: legacyEnabled,
        auditRequest: { headers: { get: (name) => nestHeader(req, name) } },
      });
      if (!result.ok) return sendJson(res, { error: result.error }, result.status);
      return sendJson(res, { ok: true });
    });
  }

  @Post("api/fnb/desktop/v1/card")
  @HttpCode(200)
  async card(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.withDevice(req, res, async (row) => {
      const body = bodyOf(req);
      const payload = str(body.card);
      if (payload.length < 4) return sendJson(res, { error: "CARD_UNKNOWN" }, 401);
      if (!row.outletId) {
        return sendJson(res, { error: "TERMINAL_NO_OUTLET" }, 400);
      }
      const ip =
        nestHeader(req, "x-forwarded-for")?.split(",")[0]?.trim() ||
        nestHeader(req, "x-real-ip") ||
        "unknown";
      assertPinLoginQuota(ip);
      const authMode = await getFnbSetting("staff.authMode", {
        org: row.organizationId,
        outlet: row.outletId,
      });
      const pinRaw = typeof body.pin === "string" ? body.pin.trim() : "";
      if (isCardAndPinMode(authMode) && !pinRaw) {
        return sendJson(res, { error: "PIN_REQUIRED" }, 401);
      }

      const auth = isCardAndPinMode(authMode)
        ? await authenticateStaffAccessCardAndPin({
            organizationId: row.organizationId,
            outletId: row.outletId,
            payload,
            pin: pinRaw,
          })
        : await authenticateStaffAccessCard({
            organizationId: row.organizationId,
            outletId: row.outletId,
            payload,
          });
      if (!auth.ok) return sendJson(res, { error: auth.error }, auth.status);
      await ensurePinClockInForStaff({
        organizationId: row.organizationId,
        staffRosterId: auth.staff.id,
        staffCode: auth.staff.staffCode,
        outletId: row.outletId,
      });
      const minted = await mintStaffPinSession({
        staff: auth.staff,
        organizationId: row.organizationId,
        sessionOutletId: row.outletId,
      });
      await recordFbAudit(
        { userId: auth.staff.id, request: { headers: { get: (name) => nestHeader(req, name) } } },
        "StaffRoster",
        auth.staff.id,
        "ACCESS_CARD_LOGIN",
        { last4: auth.staff.accessCardLast4 ?? null },
      );
      return sendJson(res, {
        token: minted.token,
        user: {
          id: auth.staff.id,
          login: minted.user.login,
          fullName: auth.staff.fullName,
          role: minted.roleCode,
          permissions: minted.permissions,
        },
      });
    });
  }

  @Post("api/fnb/desktop/v1/staff/:id/access-card")
  @HttpCode(200)
  async bindStaffCard(@Param("id") id: string, @Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.withDevice(req, res, async (row) => {
      const session = await staffSession(req);
      const scopeDenied = await assertDesktopPinStaffSession(row, session);
      if (scopeDenied) return sendJson(res, { error: scopeDenied.error, code: scopeDenied.code }, scopeDenied.status);
      const denied = denyUnlessAnyPermission(session!, ROSTER_WRITE);
      if (denied) return sendJson(res, denied.body, denied.status);
      if (!row.outletId) return sendJson(res, { error: "Outlet is required", code: "TERMINAL_NO_OUTLET" }, 400);
      const targetOk = await hasStaffOutletAccess(row.organizationId, id, row.outletId);
      if (!targetOk) return sendJson(res, { error: "Staff not found" }, 404);
      const payload = str(bodyOf(req).card);
      const result = await bindAccessCardToStaff({
        organizationId: row.organizationId,
        staffId: id,
        payload,
        actorUserId: session.sub,
        request: { headers: { get: (name) => nestHeader(req, name) } },
      });
      if (!result.ok) return sendJson(res, { error: result.error }, result.status);
      return sendJson(res, {
        hasAccessCard: result.hasAccessCard,
        accessCardLast4: result.accessCardLast4,
        rebound: result.rebound,
      });
    });
  }

  @Post("api/fnb/desktop/v1/staff/:id/access-card/revoke")
  @HttpCode(200)
  async revokeStaffCard(@Param("id") id: string, @Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.withDevice(req, res, async (row) => {
      const session = await staffSession(req);
      const scopeDenied = await assertDesktopPinStaffSession(row, session);
      if (scopeDenied) return sendJson(res, { error: scopeDenied.error, code: scopeDenied.code }, scopeDenied.status);
      const denied = denyUnlessAnyPermission(session!, ROSTER_WRITE);
      if (denied) return sendJson(res, denied.body, denied.status);
      if (!row.outletId) return sendJson(res, { error: "Outlet is required", code: "TERMINAL_NO_OUTLET" }, 400);
      const targetOk = await hasStaffOutletAccess(row.organizationId, id, row.outletId);
      if (!targetOk) return sendJson(res, { error: "Staff not found" }, 404);
      const result = await revokeAccessCardFromStaff({
        organizationId: row.organizationId,
        staffId: id,
        actorUserId: session.sub,
        request: { headers: { get: (name) => nestHeader(req, name) } },
      });
      if (!result.ok) return sendJson(res, { error: result.error }, result.status);
      return sendJson(res, { hasAccessCard: false, accessCardLast4: null });
    });
  }

  @Post("api/fnb/desktop/v1/printer-binding")
  @HttpCode(200)
  async bindPrinter(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.withDevice(req, res, async (row) => {
      if (!row.outletId) return sendJson(res, { error: "Outlet is required" }, 400);
      const body = bodyOf(req);
      const printerId = str(body.printerId);
      const windowsPrinterName = str(body.windowsPrinterName);
      if (!printerId || !windowsPrinterName) return sendJson(res, { error: "printerId and windowsPrinterName are required" }, 400);
      const printer = await prisma.fnbPrinter.findFirst({
        where: { id: printerId, organizationId: row.organizationId, outletId: row.outletId },
      });
      if (!printer) return sendJson(res, { error: "Printer not found" }, 404);
      const saved = await prisma.fnbPrinterBinding.upsert({
        where: { deviceId: row.id },
        create: {
          organizationId: row.organizationId,
          outletId: row.outletId,
          deviceId: row.id,
          printerId,
          windowsPrinterName,
        },
        update: { printerId, windowsPrinterName },
      });
      return sendJson(res, { printerId: saved.printerId, windowsPrinterName: saved.windowsPrinterName });
    });
  }

  @Get("api/fnb/desktop/v1/payment-methods")
  @HttpCode(200)
  async paymentMethods(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.withDevice(req, res, async (row) => {
      if (row.status !== "ACTIVE") {
        return sendJson(res, { error: "Device is not approved", code: "NOT_APPROVED" }, 403);
      }
      return sendJson(res, { methods: await desktopPaymentMethods(row.organizationId) });
    });
  }

  @Get("api/fnb/desktop/v1/in-house")
  @HttpCode(200)
  async inHouse(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.withDevice(req, res, async (row) => {
      if (row.status !== "ACTIVE") {
        return sendJson(res, { error: "Device is not approved", code: "NOT_APPROVED" }, 403);
      }
      const query = new URL(req.originalUrl ?? req.url ?? "/", "http://127.0.0.1").searchParams.get("query") ?? "";
      try {
        return sendJson(res, { guests: await desktopInHouse(query) });
      } catch (err) {
        await sendRouteError(res, err);
        return;
      }
    });
  }

  @Get("api/fnb/desktop/v1/closed-checks")
  @HttpCode(200)
  async closedChecks(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.withDevice(req, res, async (row) => {
      if (row.status !== "ACTIVE") {
        return sendJson(res, { error: "Device is not approved", code: "NOT_APPROVED" }, 403);
      }
      return sendJson(res, await desktopClosedChecks(row.organizationId, row.outletId));
    });
  }

  @Post("api/fnb/desktop/v1/ops")
  @HttpCode(200)
  async ops(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.withDevice(req, res, async (row) => {
      const body = bodyOf(req);
      const clientOpId = str(body.clientOpId).trim();
      const kind = str(body.kind).trim() || "ping";
      if (!clientOpId) return sendJson(res, { error: "clientOpId is required" }, 400);
      const payload = body.payload && typeof body.payload === "object" ? (body.payload as Record<string, unknown>) : {};
      const staffToken = nestHeader(req, "x-fnb-staff") ?? "";
      const session = staffToken
        ? await getSatelliteSession({
            cookies: { get: () => undefined },
            headers: { get: (name) => (name.toLowerCase() === "authorization" ? `Bearer ${staffToken}` : null) },
          })
        : null;
      if (kind !== "ping" && kind !== "print.job" && !session) {
        return sendJson(res, { error: "Staff session required", code: "STAFF_REQUIRED" }, 401);
      }
      if (session && kind !== "ping" && kind !== "print.job") {
        const scopeDenied = await assertDesktopPinStaffSession(row, session);
        if (scopeDenied) return sendJson(res, { error: scopeDenied.error, code: scopeDenied.code }, scopeDenied.status);
      }
      const applied = await ensureClientOp(row.organizationId, clientOpId, `desktop.ops.${kind}`, async () => {
        const result = await applyDesktopOp({
          organizationId: row.organizationId,
          outletId: row.outletId,
          deviceId: row.id,
          session,
          kind,
          payload,
          clientOpId,
        });
        return result;
      });
      const result = applied.body;
      if (!result.ok) return sendJson(res, { replayed: applied.duplicate, ...result.body }, result.status);
      return sendJson(res, { replayed: applied.duplicate, ...result.body });
    });
  }

  @Get("api/fnb/desktop/v1/print-relay")
  @HttpCode(200)
  async printRelay(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.withDevice(req, res, async (row) => {
      const printable = await claimQueuedRelayPrintJobs(row.organizationId, row.id);
      return sendJson(res, {
        jobs: printable.map((job) => ({
          printJobId: job.id,
          clientPrintJobId: job.clientPrintJobId ?? job.id,
          deliverySeq: job.relayDeliverySeq,
          type: job.type,
          payload: job.payload,
        })),
      });
    });
  }

  @Get("api/fnb/desktop/v1/shift")
  @HttpCode(200)
  async shift(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.withDevice(req, res, async (row) => {
      const session = await staffSession(req);
      const scopeDenied = await assertDesktopPinStaffSession(row, session);
      if (scopeDenied) return sendJson(res, { error: scopeDenied.error, code: scopeDenied.code }, scopeDenied.status);
      const staff = {
        login: session!.login ?? "",
        email: session!.email,
        role: session!.role ?? "",
        permissions: session!.permissions,
        isOwner: session!.isOwner,
        pin: session!.pin,
      };
      if (!sessionHasFnbPermission(staff, PERMISSIONS.SCREEN_SALES) && !sessionHasFnbPermission(staff, PERMISSIONS.SHIFTS_OPEN)) {
        return sendJson(res, { error: "Forbidden", code: "FORBIDDEN" }, 403);
      }
      return sendJson(res, await desktopShiftSnapshot(row.organizationId, row.outletId));
    });
  }

  @Get("api/fnb/desktop/v1/shift/x-report")
  @HttpCode(200)
  async shiftXReport(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.withDevice(req, res, async (row) => {
      const session = await staffSession(req);
      const scopeDenied = await assertDesktopPinStaffSession(row, session);
      if (scopeDenied) return sendJson(res, { error: scopeDenied.error, code: scopeDenied.code }, scopeDenied.status);
      const staff = {
        login: session!.login ?? "",
        email: session!.email,
        role: session!.role ?? "",
        permissions: session!.permissions,
        isOwner: session!.isOwner,
        pin: session!.pin,
      };
      if (!sessionHasFnbPermission(staff, PERMISSIONS.SCREEN_SALES)) {
        return sendJson(res, { error: "Forbidden", code: "FORBIDDEN" }, 403);
      }
      const snap = await desktopShiftSnapshot(row.organizationId, row.outletId);
      const shiftId = typeof snap.shift?.id === "string" ? snap.shift.id : "";
      if (!shiftId) return sendJson(res, { error: "Open shift not found" }, 404);
      const report = await buildShiftXReport(row.organizationId, shiftId);
      if (!report) return sendJson(res, { error: "Shift not found" }, 404);
      return sendJson(res, report);
    });
  }

  @Get("api/fnb/desktop/v1/shift/day-close")
  @HttpCode(200)
  async shiftDayClose(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.withDevice(req, res, async (row) => {
      const session = await staffSession(req);
      const scopeDenied = await assertDesktopPinStaffSession(row, session);
      if (scopeDenied) return sendJson(res, { error: scopeDenied.error, code: scopeDenied.code }, scopeDenied.status);
      const staff = {
        login: session!.login ?? "",
        email: session!.email,
        role: session!.role ?? "",
        permissions: session!.permissions,
        isOwner: session!.isOwner,
        pin: session!.pin,
      };
      if (!sessionHasFnbPermission(staff, PERMISSIONS.SHIFTS_CLOSE)) {
        return sendJson(res, { error: "Forbidden", code: "FORBIDDEN" }, 403);
      }
      const snap = await desktopShiftSnapshot(row.organizationId, row.outletId);
      const shiftId = typeof snap.shift?.id === "string" ? snap.shift.id : "";
      if (!shiftId) return sendJson(res, { error: "Open shift not found" }, 404);
      const packed = await desktopDayClose(row.organizationId, shiftId, session!.fullName || session!.login || "Cashier");
      if (!packed) return sendJson(res, { error: "Shift not found" }, 404);
      return sendJson(res, packed);
    });
  }

  @Get("api/fnb/desktop/v1/update-manifest")
  @HttpCode(200)
  async updateManifest(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.withDevice(req, res, async () => {
      return sendJson(res, { available: false, version: "", sha256: "", signature: "", url: "" });
    });
  }

  @Get("api/fnb/desktop/v1/kds")
  @HttpCode(200)
  async kds(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.withDevice(req, res, async (row) => {
      return sendJson(res, { lines: await listDesktopKdsLines(row) });
    });
  }

  @Get("api/fnb/desktop/v1/stream")
  async stream(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    try {
      const token = bearer(req);
      const organizationId = token.split(".")[0]?.trim() ?? "";
      if (!organizationId || !token.includes(".")) {
        return sendJson(res, { error: "Unauthorized", code: "DEVICE_REVOKED" }, 401);
      }
      await runWithSatelliteTenant({ organizationId }, async () => {
        const found = await prisma.fnbDesktopDevice.findFirst({ where: { tokenHash: hashSecret(token) } });
        if (!found || found.status !== "ACTIVE") {
          return sendJson(res, { error: "Device revoked", code: "DEVICE_REVOKED" }, 401);
        }
        const row = asDevice(found);
        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        });
        res.write(`event: ready\ndata: ${JSON.stringify({ deviceId: row.id })}\n\n`);
        const push = async () => {
          const lines = await listDesktopKdsLines(row);
          res.write(`event: kds\ndata: ${JSON.stringify({ lines })}\n\n`);
        };
        await push();
        const timer = setInterval(() => void push(), 1000);
        const heartbeat = setInterval(() => {
          res.write(`event: ping\ndata: ${JSON.stringify({ t: Date.now() })}\n\n`);
        }, 15_000);
        req.on("close", () => {
          clearInterval(timer);
          clearInterval(heartbeat);
        });
      });
    } catch (err) {
      if (!res.headersSent) await sendRouteError(res, err);
      else res.end();
    }
  }

  private async withDevice(req: Request, res: Response, fn: (row: DeviceRow) => Promise<unknown>) {
    try {
      const token = bearer(req);
      const organizationId = token.split(".")[0]?.trim() ?? "";
      if (!organizationId || !token.includes(".")) {
        return sendJson(res, { error: "Unauthorized", code: "DEVICE_REVOKED" }, 401);
      }
      await runWithSatelliteTenant({ organizationId }, async () => {
        const found = await prisma.fnbDesktopDevice.findFirst({ where: { tokenHash: hashSecret(token) } });
        if (!found || found.status !== "ACTIVE") {
          return sendJson(res, { error: "Device revoked", code: "DEVICE_REVOKED" }, 401);
        }
        return fn(asDevice(found));
      });
    } catch (err) {
      await sendRouteError(res, err);
    }
  }
}

@Controller()
export class AdminDesktopDevicesController {
  @Get("api/admin/desktop-devices")
  @HttpCode(200)
  async list(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    if (!(await enterFnbStaff(req, res))) return;
    try {
      const session = await fnbNestSession(req);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.SCREEN_ADMIN_SETTINGS);
        if (denied) return sendJson(res, denied.body, denied.status);
        const organizationId = requestOrganizationId();
        const [devices, printers] = await Promise.all([
          prisma.fnbDesktopDevice.findMany({ where: { organizationId }, orderBy: { createdAt: "desc" } }),
          prisma.fnbPrinter.findMany({ where: { organizationId }, orderBy: { name: "asc" } }),
        ]);
        return sendJson(res, {
          devices: devices.map((d) => publicDevice(asDevice(d))),
          printers: printers.map((p) => publicPrinter(p as PrinterRow)),
        });
      });
    } catch (err) {
      await sendRouteError(res, err);
    }
  }

  @Post("api/admin/desktop-devices/:id/approve")
  @HttpCode(200)
  async approve(@Param("id") id: string, @Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.mutate(req, res, async () => {
      const organizationId = requestOrganizationId();
      const body = bodyOf(req);
      const current = await prisma.fnbDesktopDevice.findFirst({ where: { id, organizationId } });
      const outletId = str(body.outletId).trim() || current?.outletId || null;
      const outletExists = outletId
        ? Boolean(await prisma.outlet.findFirst({ where: { id: outletId, organizationId }, select: { id: true } }))
        : true;
      const result = await approveDevice({
        row: current ? asDevice(current) : null,
        profile: str(body.profile) || "CASHIER",
        outletId,
        outletExists,
        now: new Date(),
        save: saveDevice,
      });
      if (!result.ok) return sendJson(res, result.body, result.status);
      return sendJson(res, result.body);
    });
  }

  @Post("api/admin/desktop-devices/:id/revoke")
  @HttpCode(200)
  async revoke(@Param("id") id: string, @Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.mutate(req, res, async () => {
      const organizationId = requestOrganizationId();
      const current = await prisma.fnbDesktopDevice.findFirst({ where: { id, organizationId } });
      const result = await revokeDevice({
        row: current ? asDevice(current) : null,
        now: new Date(),
        save: saveDevice,
      });
      if (!result.ok) return sendJson(res, result.body, result.status);
      return sendJson(res, result.body);
    });
  }

  @Patch("api/admin/desktop-devices/:id")
  @HttpCode(200)
  async patch(@Param("id") id: string, @Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.mutate(req, res, async () => {
      const organizationId = requestOrganizationId();
      const body = bodyOf(req);
      const current = await prisma.fnbDesktopDevice.findFirst({ where: { id, organizationId } });
      if (!current) return sendJson(res, { error: "Device not found" }, 404);
      const profile = str(body.profile) || current.profile;
      const outletId = str(body.outletId).trim() || current.outletId;
      const saved = await saveDevice({
        ...asDevice(current),
        profile: profile as DesktopProfile,
        outletId,
        name: str(body.name).trim() || current.name,
      });
      return sendJson(res, { device: publicDevice(saved) });
    });
  }

  @Post("api/admin/desktop-printers")
  @HttpCode(200)
  async createPrinter(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.mutate(req, res, async () => {
      const organizationId = requestOrganizationId();
      const body = bodyOf(req);
      const outletId = str(body.outletId).trim();
      const checked = validatePrinter({
        name: str(body.name),
        kind: str(body.kind),
        widthMm: typeof body.widthMm === "number" ? body.widthMm : 80,
        host: str(body.host),
        port: typeof body.port === "number" ? body.port : null,
      });
      if (!checked.ok) return sendJson(res, checked.body, checked.status);
      const outlet = await prisma.outlet.findFirst({ where: { id: outletId, organizationId }, select: { id: true } });
      if (!outlet) return sendJson(res, { error: "Outlet not found" }, 404);
      const created = await prisma.fnbPrinter.create({
        data: {
          organizationId,
          outletId,
          name: str(body.name).trim(),
          kind: checked.body.kind,
          widthMm: checked.body.widthMm,
          codePage: str(body.codePage) || "CP857",
          cutter: body.cutter !== false,
          drawerPin: typeof body.drawerPin === "number" ? body.drawerPin : null,
          host: checked.body.host,
          port: checked.body.port,
          printRelayDeviceId: str(body.printRelayDeviceId) || null,
        },
      });
      return sendJson(res, { printer: publicPrinter(created as PrinterRow) });
    });
  }

  @Post("api/admin/desktop-print-routes")
  @HttpCode(200)
  async createPrintRoute(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.mutate(req, res, async () => {
      const organizationId = requestOrganizationId();
      const body = bodyOf(req);
      const outletId = str(body.outletId).trim();
      const checked = validateKitchenRoute({
        documentType: str(body.documentType),
        printerId: str(body.printerId),
        copies: typeof body.copies === "number" ? body.copies : 1,
      });
      if (!checked.ok) return sendJson(res, checked.body, checked.status);
      const printer = await prisma.fnbPrinter.findFirst({
        where: { id: checked.body.printerId, organizationId, outletId },
      });
      if (!printer) return sendJson(res, { error: "Printer not found" }, 404);
      const created = await prisma.fnbPrintRoute.create({
        data: {
          organizationId,
          outletId,
          documentType: checked.body.documentType,
          station: str(body.station) || null,
          categoryId: str(body.categoryId) || null,
          printerId: checked.body.printerId,
          copies: checked.body.copies,
          hallId: str(body.hallId) || null,
          deviceId: str(body.deviceId) || null,
        },
      });
      return sendJson(res, { route: publicKitchenRoute(created) });
    });
  }

  private async mutate(req: Request, res: Response, fn: () => Promise<unknown>) {
    if (!(await enterFnbStaff(req, res))) return;
    try {
      const session = await fnbNestSession(req);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.SCREEN_ADMIN_SETTINGS);
        if (denied) return sendJson(res, denied.body, denied.status);
        return fn();
      });
    } catch (err) {
      await sendRouteError(res, err);
    }
  }
}
