import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { listNightAuditRunsReport } from '@/lib/services/reports.service';


@Controller()
@UseGuards(HotelStaffGuard)
export class ReportsNightAuditRunsController {
  @Get("api/reports/night-audit-runs")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.NIGHT_AUDIT_RUN);
    const limit = Number(requestUrl.searchParams.get('limit') ?? 100);
    return serialize(await listNightAuditRunsReport(limit));
    });
  }
}
