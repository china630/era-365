import { Controller, Get, HttpCode, Patch, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { prisma } from "@/lib/prisma";
import { denyUnlessAnyPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { staffHasManagerQueueDeciderRole } from "@/lib/manager-queue-session";
import { requestOrganizationId } from "@/lib/request-organization";
import { resolveSessionStaffRosterId } from "@/lib/staff-roster-session";
import {
  enterFnbStaff,
  fnbNestSession,
  nestOutletId,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
  requireOutletScopeForSession,
  denyPinOutletAccess,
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
        const scoped = await requireOutletScopeForSession(session!, httpReq, httpRes, sendJson);
        if (session?.pin === true && !scoped) return;
        const organizationId = requestOrganizationId();
        const outletId = scoped ?? session?.outletId?.trim() ?? nestOutletId(httpReq) ?? null;
        const recipientStaffRosterId = await resolveSessionStaffRosterId(organizationId, session);
        const managerInbox = staffHasManagerQueueDeciderRole(session);
        const rows = await prisma.fnbWaiterNotification.findMany({
          where: {
            organizationId,
            ...(outletId ? { outletId } : {}),
            readAt: null,
            OR: [
              ...(recipientStaffRosterId
                ? [{ recipientStaffRosterId }]
                : [{ recipientStaffRosterId: "__none__" }]),
              ...(managerInbox
                ? [{ kind: "MANAGER_REQUEST", recipientStaffRosterId: null }]
                : []),
            ],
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
        const scoped = await requireOutletScopeForSession(session!, httpReq, httpRes, sendJson);
        if (session?.pin === true && !scoped) return;
        const recipientStaffRosterId = await resolveSessionStaffRosterId(organizationId, session);
        if (!recipientStaffRosterId) return sendJson(httpRes, { error: "Not found" }, 404);
        const managerInbox = staffHasManagerQueueDeciderRole(session);
        const existing = await prisma.fnbWaiterNotification.findFirst({
          where: {
            id: httpReq.params.id,
            organizationId,
            OR: [
              { recipientStaffRosterId },
              ...(managerInbox ? [{ kind: "MANAGER_REQUEST", recipientStaffRosterId: null }] : []),
            ],
          },
        });
        if (!existing) return sendJson(httpRes, { error: "Not found" }, 404);
        if (await denyPinOutletAccess(session, existing.outletId, httpRes, sendJson)) return;
        const row = await prisma.fnbWaiterNotification.updateMany({
          where: { id: httpReq.params.id, organizationId, recipientStaffRosterId },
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
        const scoped = await requireOutletScopeForSession(session!, httpReq, httpRes, sendJson);
        if (session?.pin === true && !scoped) return;
        const organizationId = requestOrganizationId();
        const outletId = scoped ?? session?.outletId?.trim() ?? nestOutletId(httpReq) ?? null;
        const recipientStaffRosterId = await resolveSessionStaffRosterId(organizationId, session);
        if (!recipientStaffRosterId) return sendJson(httpRes, { ok: true });
        const managerInbox = staffHasManagerQueueDeciderRole(session);
        await prisma.fnbWaiterNotification.updateMany({
          where: {
            organizationId,
            ...(outletId ? { outletId } : {}),
            readAt: null,
            OR: [
              { recipientStaffRosterId },
              ...(managerInbox ? [{ kind: "MANAGER_REQUEST", recipientStaffRosterId: null }] : []),
            ],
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
