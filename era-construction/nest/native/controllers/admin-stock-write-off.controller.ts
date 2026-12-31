import { Body, Controller, Get, HttpCode, Patch, Req, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { stockWriteOffTimingModeSchema, SATELLITE_STOCK_WRITE_OFF_KEYS } from "@era/contracts";
import { fetchStockWriteOffPolicy, putStockWriteOffPolicy } from "@era/satellite-kit";
import { assertPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import type { StaffSession } from "@/lib/api-utils";
import { resolveConstructionStockWriteOffTiming } from "@/lib/stock-write-off/stock-write-off-timing.service";
import { Staff } from "../decorators/staff-session.decorator";
import { ConstructionStaffGuard } from "../guards/staff.guard";
import { withStaffTenant } from "../tenant";
import type { ConstructionRequest } from "../session";

const patchSchema = z.object({ timingMode: stockWriteOffTimingModeSchema });

@Controller("api/admin/stock-write-off")
@UseGuards(ConstructionStaffGuard)
export class AdminStockWriteOffController {
  @Get()
  @HttpCode(200)
  get(@Req() req: ConstructionRequest, @Staff() session: StaffSession) {
    return withStaffTenant(req, session, async () => {
      assertPermission(session, PERMISSIONS.SCREEN_ADMIN_SETTINGS);
      const organizationId = session.organizationId;
      const resolved = await resolveConstructionStockWriteOffTiming(organizationId);
      const policy = await fetchStockWriteOffPolicy(
        organizationId,
        SATELLITE_STOCK_WRITE_OFF_KEYS.CONSTRUCTION,
      );
      return {
        effectiveTiming: resolved.effective,
        policy,
        hasOrchestratorPolicy: resolved.hasOrchestratorPolicy,
      };
    });
  }

  @Patch()
  @HttpCode(200)
  patch(
    @Req() req: ConstructionRequest,
    @Staff() session: StaffSession,
    @Body() raw: unknown,
  ) {
    return withStaffTenant(req, session, async () => {
      assertPermission(session, PERMISSIONS.SCREEN_ADMIN_SETTINGS);
      const organizationId = session.organizationId;
      const body = patchSchema.parse(raw ?? {});
      const policy = await putStockWriteOffPolicy({
        organizationId,
        satelliteKey: SATELLITE_STOCK_WRITE_OFF_KEYS.CONSTRUCTION,
        timingMode: body.timingMode,
        actorUserId: session.sub ?? null,
      });
      const resolved = await resolveConstructionStockWriteOffTiming(organizationId);
      return {
        effectiveTiming: resolved.effective,
        policy,
        hasOrchestratorPolicy: resolved.hasOrchestratorPolicy,
      };
    });
  }
}