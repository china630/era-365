import { Controller, Get, HttpCode, Patch, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { stockWriteOffTimingModeSchema, SATELLITE_STOCK_WRITE_OFF_KEYS } from "@era/contracts";
import { putStockWriteOffPolicy, fetchStockWriteOffPolicy } from "@era/satellite-kit";
import { withClinicHttp, clinicRoute, clinicBody } from "../../bridge";
import { assertClinicAdminRoute } from "@/lib/auth/clinic-admin-guard";
import { requestOrganizationId } from "@/lib/request-organization";
import { resolveClinicStockWriteOffTiming } from "@/lib/stock-write-off/stock-write-off-timing.service";

const patchSchema = z.object({
  timingMode: stockWriteOffTimingModeSchema,
});

@Controller()
export class AdminStockWriteOffController {
  @Get("api/admin/stock-write-off")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request) {
    return withClinicHttp(httpReq, async () => {
      const guard = await assertClinicAdminRoute(clinicRoute(httpReq));
      if (guard.error) return clinicBody(guard.error);
      const organizationId = requestOrganizationId();
      if (!organizationId) return clinicBody({ error: "Unauthorized" }, 401);
      const resolved = await resolveClinicStockWriteOffTiming(organizationId);
      const policy = await fetchStockWriteOffPolicy(
        organizationId,
        SATELLITE_STOCK_WRITE_OFF_KEYS.CLINIC,
      );
      return {
        effectiveTiming: resolved.effective,
        policy,
        hasOrchestratorPolicy: resolved.hasOrchestratorPolicy,
      };
    });
  }

  @Patch("api/admin/stock-write-off")
  @HttpCode(200)
  async patch_1(@Req() httpReq: Request) {
    return withClinicHttp(httpReq, async () => {
      const guard = await assertClinicAdminRoute(clinicRoute(httpReq));
      if (guard.error) return clinicBody(guard.error);
      const organizationId = requestOrganizationId();
      if (!organizationId) return clinicBody({ error: "Unauthorized" }, 401);
      const body = patchSchema.parse(httpReq.body ?? {});
      const policy = await putStockWriteOffPolicy({
        organizationId,
        satelliteKey: SATELLITE_STOCK_WRITE_OFF_KEYS.CLINIC,
        timingMode: body.timingMode,
        actorUserId: guard.session.sub,
      });
      const resolved = await resolveClinicStockWriteOffTiming(organizationId);
      return {
        effectiveTiming: resolved.effective,
        policy,
        hasOrchestratorPolicy: resolved.hasOrchestratorPolicy,
      };
    });
  }
}