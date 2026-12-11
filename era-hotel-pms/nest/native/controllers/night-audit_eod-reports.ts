import { Controller, HttpException, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { todayBakuYmd } from '@era/satellite-kit/time';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { getEodReport, type EodReportType } from '@/lib/services/night-audit-eod-reports.service';
const typeSchema = z.enum([
  'cancelled',
  'created',
  'folio-transactions',
  'room-price-control',
  'no-shows',
  'room-moves',
  'vip-in-house',
]);

@Controller()
@UseGuards(HotelStaffGuard)
export class NightAuditEodReportsController {
  @Get("api/night-audit/eod-reports")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.REPORTS_READ);
    const url = requestUrl;
    const parsed = typeSchema.safeParse(url.searchParams.get('type'));
    if (!parsed.success) {
      throw new HttpException({ error: 
        'type must be cancelled|created|folio-transactions|room-price-control|no-shows|room-moves|vip-in-house' }, 400);
    }
    const today = todayBakuYmd();
    const date = url.searchParams.get('date') ?? today;
    return serialize(await getEodReport(parsed.data as EodReportType, date));
    });
  }
}
