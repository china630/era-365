import { Controller, Get, HttpCode, Patch, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { stockWriteOffTimingModeSchema, SATELLITE_STOCK_WRITE_OFF_KEYS } from "@era/contracts";
import { fetchStockWriteOffPolicy, putStockWriteOffPolicy } from "@era/satellite-kit";
import { assertPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { requestOrganizationId } from "@/lib/request-organization";
import { resolveRetailStockWriteOffTiming } from "@/lib/stock-write-off/stock-write-off-timing.service";
import {
  enterRetailStaff,
  retailNestSession,
  runWithRetailTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

@Controller()
export class AdminStockWriteOffController {
  @Get("api/admin/stock-write-off")
  @HttpCode(200)
  async get(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterRetailStaff(httpReq, httpRes))) return;
    try {
      const session = await retailNestSession(httpReq);
      await runWithRetailTenant(session, async () => {
        if (!session) return sendJson(httpRes, { error: "Unauthorized" }, 401);
        assertPermission(session, PERMISSIONS.ADMIN_SETTINGS);
        const org = requestOrganizationId();
        if (!org) return sendJson(httpRes, { error: "Unauthorized" }, 401);
        const resolved = await resolveRetailStockWriteOffTiming(org);
        const policy = await fetchStockWriteOffPolicy(org, SATELLITE_STOCK_WRITE_OFF_KEYS.RETAIL);
        return sendJson(httpRes, {
          effectiveTiming: resolved.effective,
          policy,
          hasOrchestratorPolicy: resolved.hasOrchestratorPolicy,
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Patch("api/admin/stock-write-off")
  @HttpCode(200)
  async patch(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterRetailStaff(httpReq, httpRes))) return;
    try {
      const session = await retailNestSession(httpReq);
      await runWithRetailTenant(session, async () => {
        if (!session) return sendJson(httpRes, { error: "Unauthorized" }, 401);
        assertPermission(session, PERMISSIONS.ADMIN_SETTINGS);
        const org = requestOrganizationId();
        if (!org) return sendJson(httpRes, { error: "Unauthorized" }, 401);
        const body = z.object({ timingMode: stockWriteOffTimingModeSchema }).parse(httpReq.body ?? {});
        const policy = await putStockWriteOffPolicy({
          organizationId: org,
          satelliteKey: SATELLITE_STOCK_WRITE_OFF_KEYS.RETAIL,
          timingMode: body.timingMode,
          actorUserId: session.sub ?? null,
        });
        const resolved = await resolveRetailStockWriteOffTiming(org);
        return sendJson(httpRes, {
          effectiveTiming: resolved.effective,
          policy,
          hasOrchestratorPolicy: resolved.hasOrchestratorPolicy,
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}