/** Waiter kitchen board (spec §23.1). */
import { Controller, Get, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { denyUnlessAnyPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { requestOrganizationId } from "@/lib/request-organization";
import { listWaiterKitchenLines, markLinesServed } from "@/lib/waiter-kitchen.service";
import { resolveSessionStaffRosterId } from "@/lib/staff-roster-session";
import { backfillKitchenReadyPrintJobs } from "@/lib/kitchen-notifications.service";
import {
  enterFnbStaff,
  fnbNestSession,
  nestOutletId,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
  requireOutletScopeForSession,
} from "../../bridge";

@Controller()
export class WaiterKitchenLinesController {
  @Get("api/waiter/kitchen-lines")
  @HttpCode(200)
  async list(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [
          PERMISSIONS.SCREEN_WAITER_KITCHEN,
          PERMISSIONS.SCREEN_SALES,
          PERMISSIONS.SCREEN_KDS,
        ]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const organizationId = requestOrganizationId();
        await backfillKitchenReadyPrintJobs(organizationId);
        const scoped = await requireOutletScopeForSession(session!, httpReq, httpRes, sendJson);
        if (session?.pin === true && !scoped) return;
        const outletId = scoped ?? session?.outletId?.trim() ?? nestOutletId(httpReq) ?? null;
        if (!outletId) return sendJson(httpRes, { error: "Outlet required" }, 400);
        const scope =
          typeof httpReq.query.scope === "string" && httpReq.query.scope === "all" ? "all" : "mine";
        const tabRaw = typeof httpReq.query.tab === "string" ? httpReq.query.tab : "ready";
        const tab =
          tabRaw === "prep" ? "prep" : tabRaw === "active" ? "active" : ("ready" as const);
        const courseRaw = httpReq.query.course;
        const courseNumber =
          typeof courseRaw === "string" && courseRaw.trim()
            ? Math.trunc(Number(courseRaw))
            : null;
        const tableQuery =
          typeof httpReq.query.table === "string" ? httpReq.query.table : null;
        const waiterStaffRosterId = await resolveSessionStaffRosterId(organizationId, session);
        const lines = await listWaiterKitchenLines({
          organizationId,
          outletId,
          scope,
          waiterStaffRosterId,
          tab,
          courseNumber: Number.isFinite(courseNumber) ? courseNumber : null,
          tableQuery,
        });
        return sendJson(httpRes, { lines });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Post("api/waiter/kitchen-lines/serve")
  @HttpCode(200)
  async serve(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [
          PERMISSIONS.SCREEN_WAITER_KITCHEN,
          PERMISSIONS.SCREEN_SALES,
        ]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const body = z.object({ lineIds: z.array(z.string().min(1)).min(1) }).parse(httpReq.body ?? {});
        const organizationId = requestOrganizationId();
        const scoped = await requireOutletScopeForSession(session!, httpReq, httpRes, sendJson);
        if (session?.pin === true && !scoped) return;
        const outletId = scoped ?? session?.outletId?.trim() ?? nestOutletId(httpReq) ?? null;
        if (!outletId) return sendJson(httpRes, { error: "Outlet required" }, 400);
        const served = await markLinesServed({ organizationId, outletId, lineIds: body.lineIds });
        return sendJson(httpRes, { served });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}