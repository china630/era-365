import { Controller, Get, HttpCode, Patch, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { denyUnlessAnyPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { requestOrganizationId } from "@/lib/request-organization";
import {
  enterFnbStaff,
  fnbNestSession,
  nestOutletId,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

@Controller()
export class WaiterNotificationsController {
  @Get("api/waiter/notifications")
  @HttpCode(200)
  async list(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [
          PERMISSIONS.SCREEN_WAITER_KITCHEN,
          PERMISSIONS.SCREEN_SALES,
        ]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const organizationId = requestOrganizationId();
        const outletId = session?.outletId?.trim() || nestOutletId(httpReq);
        const rows = await prisma.fnbWaiterNotification.findMany({
          where: {
            organizationId,
            ...(outletId ? { outletId } : {}),
            readAt: null,
          },
          orderBy: { createdAt: "desc" },
          take: 50,
        });
        return sendJson(httpRes, { notifications: rows });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Patch("api/waiter/notifications/:id")
  @HttpCode(200)
  async read(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [
          PERMISSIONS.SCREEN_WAITER_KITCHEN,
          PERMISSIONS.SCREEN_SALES,
        ]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const organizationId = requestOrganizationId();
        const row = await prisma.fnbWaiterNotification.updateMany({
          where: { id: httpReq.params.id, organizationId },
          data: { readAt: new Date() },
        });
        if (row.count === 0) return sendJson(httpRes, { error: "Not found" }, 404);
        return sendJson(httpRes, { ok: true });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Patch("api/waiter/notifications")
  @HttpCode(200)
  async readAll(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [
          PERMISSIONS.SCREEN_WAITER_KITCHEN,
          PERMISSIONS.SCREEN_SALES,
        ]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const organizationId = requestOrganizationId();
        const outletId = session?.outletId?.trim() || nestOutletId(httpReq);
        await prisma.fnbWaiterNotification.updateMany({
          where: {
            organizationId,
            ...(outletId ? { outletId } : {}),
            readAt: null,
          },
          data: { readAt: new Date() },
        });
        return sendJson(httpRes, { ok: true });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}