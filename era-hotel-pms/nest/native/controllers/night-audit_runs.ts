import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { assertAnyPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { listNightAuditRuns } from '@/lib/services/night-audit.service';


@Controller()
@UseGuards(HotelStaffGuard)
export class NightAuditRunsController {
  @Get("api/night-audit/runs")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertAnyPermission(session, [PERMISSIONS.SCREEN_NIGHT_AUDIT, PERMISSIONS.NIGHT_AUDIT_RUN]);
    const url = requestUrl;
    const requested = parseInt(url.searchParams.get('limit') ?? '5', 10);
    const limit = Number.isFinite(requested) ? Math.min(200, Math.max(1, requested)) : 5;
    const runs = await listNightAuditRuns(limit);
    return serialize(runs);
    });
  }
}
