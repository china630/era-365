import { Controller, Get, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { denyUnlessAnyPermission } from "@/lib/auth/require";
import {
  getStaffOutletBackfillState,
  triggerStaffOutletOrchestratorBackfillNow,
} from "@/lib/staff-outlet-orchestrator-backfill.service";
import { enterFnbStaff, fnbNestSession, runWithFnbTenant, sendJson, sendRouteError } from "../../bridge";

@Controller()
export class LaborStaffOutletSyncController {
  @Get("api/labor/staff-outlets/sync-status")
  @HttpCode(200)
  async status(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [
          PERMISSIONS.STAFF_OUTLETS_MANAGE,
          PERMISSIONS.OUTLETS_MANAGE,
        ]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        return sendJson(httpRes, getStaffOutletBackfillState());
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Post("api/labor/staff-outlets/sync-retry")
  @HttpCode(200)
  async retry(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [
          PERMISSIONS.STAFF_OUTLETS_MANAGE,
          PERMISSIONS.OUTLETS_MANAGE,
        ]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        triggerStaffOutletOrchestratorBackfillNow();
        return sendJson(httpRes, { ok: true, ...getStaffOutletBackfillState() });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}