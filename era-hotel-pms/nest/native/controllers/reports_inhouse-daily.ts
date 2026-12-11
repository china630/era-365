import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { bakuCivilUtcDate, todayBakuYmd } from '@era/satellite-kit/time';
import { listInhouseDaily } from '@/lib/services/reports.service';


@Controller()
@UseGuards(HotelStaffGuard)
export class ReportsInhouseDailyController {
  @Get("api/reports/inhouse-daily")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.REPORTS_READ);
    const dateStr = requestUrl.searchParams.get('date') ?? todayBakuYmd();
    const date = bakuCivilUtcDate(dateStr);
    return serialize(await listInhouseDaily(date));
    });
  }
}
