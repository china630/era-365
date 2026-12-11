/** F&B Windows desktop device API (milestone 2.0). */
import { Controller, Get, HttpCode, Param, Patch, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { runWithSatelliteTenant } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { requestOrganizationId } from "@/lib/request-organization";
import { getFnbSettingsBundle } from "@/lib/fnb-settings";
import {
  approveDevice,
  buildPolicy,
  hashSecret,
  heartbeatDevice,
  publicDevice,
  publicPrinter,
  readRegisterStatus,
  recordClientOp,
  registerDevice,
  revokeDevice,
  validatePrinter,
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
      return sendJson(
        res,
        buildPolicy({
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
        }),
      );
    });
  }

  @Get("api/fnb/desktop/v1/catalog")
  @HttpCode(200)
  async catalog(@Req() req: Request, @Res({ passthrough: false }) res: Response) {
    await this.withDevice(req, res, async (row) => {
      if (row.status !== "ACTIVE") {
        return sendJson(res, { error: "Device is not approved", code: "NOT_APPROVED" }, 403);
      }
      const organizationId = row.organizationId;
      const [categories, halls, tables] = await Promise.all([
        prisma.menuCategory.findMany({
          where: { organizationId },
          include: { items: { where: { active: true }, select: { id: true, name: true } } },
          orderBy: { sortOrder: "asc" },
        }),
        prisma.posHall.findMany({ where: { organizationId }, orderBy: { sortOrder: "asc" } }),
        prisma.posTable.findMany({
          where: { organizationId, ...(row.outletId ? { outletId: row.outletId } : {}) },
          orderBy: { code: "asc" },
        }),
      ]);
      return sendJson(res, {
        version: `c${categories.length}-h${halls.length}-t${tables.length}`,
        fetchedAt: new Date().toISOString(),
        categories,
        halls,
        tables,
      });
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
      const existing = await prisma.fnbClientOp.findUnique({
        where: { organizationId_clientOpId: { organizationId: row.organizationId, clientOpId } },
      });
      const result = await recordClientOp({
        existing: existing ? { responseJson: existing.responseJson } : null,
        save: async () => {
          const responseJson = { ok: true, kind };
          const saved = await prisma.fnbClientOp.create({
            data: {
              organizationId: row.organizationId,
              clientOpId,
              endpoint: "desktop.ops",
              responseJson,
            },
          });
          return { responseJson: saved.responseJson };
        },
      });
      return sendJson(res, { replayed: result.replayed, ...(result.responseJson as object) });
    });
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
