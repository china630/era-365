import { Controller, Get, HttpCode, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { z } from "zod";
import { stockWriteOffTimingModeSchema, SATELLITE_STOCK_WRITE_OFF_KEYS } from "@era/contracts";
import { fetchStockWriteOffPolicy, putStockWriteOffPolicy } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { assertPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { requestOrganizationId } from "@/lib/request-organization";
import { resolveHotelStockWriteOffTiming } from "@/lib/stock-write-off/stock-write-off-timing.service";

const patchSchema = z.object({ timingMode: stockWriteOffTimingModeSchema });

@Controller()
@UseGuards(HotelStaffGuard)
export class AdminStockWriteOffController {
  @Get("api/admin/stock-write-off")
  @HttpCode(200)
  get(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.SCREEN_SETTINGS);
      const organizationId = requestOrganizationId();
      if (!organizationId) throw new Error("Unauthorized");
      const resolved = await resolveHotelStockWriteOffTiming(organizationId);
      const policy = await fetchStockWriteOffPolicy(
        organizationId,
        SATELLITE_STOCK_WRITE_OFF_KEYS.HOTEL,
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
  patch(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.SCREEN_SETTINGS);
      const organizationId = requestOrganizationId();
      if (!organizationId) throw new Error("Unauthorized");
      const body = patchSchema.parse(httpReq.body ?? {});
      const policy = await putStockWriteOffPolicy({
        organizationId,
        satelliteKey: SATELLITE_STOCK_WRITE_OFF_KEYS.HOTEL,
        timingMode: body.timingMode,
        actorUserId: session.sub ?? null,
      });
      const resolved = await resolveHotelStockWriteOffTiming(organizationId);
      return {
        effectiveTiming: resolved.effective,
        policy,
        hasOrchestratorPolicy: resolved.hasOrchestratorPolicy,
      };
    });
  }
}