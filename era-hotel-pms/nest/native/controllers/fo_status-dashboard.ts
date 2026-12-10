import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { assertAnyPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { hotelDateKey } from '@/lib/hotel-calendar';
import { getCurrentBusinessDate } from '@/lib/services/business-date.service';
import { getFoStatusDashboard } from '@/lib/services/fo-status-dashboard.service';
const YMD = /^\d{4}-\d{2}-\d{2}$/;

@Controller()
@UseGuards(HotelStaffGuard)
export class FoStatusDashboardController {
  @Get("api/fo/status-dashboard")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertAnyPermission(session, [PERMISSIONS.REPORTS_READ, PERMISSIONS.RESERVATIONS_READ]);
    const url = requestUrl;
    const dateParam = url.searchParams.get('date');
    const day =
      dateParam && YMD.test(dateParam)
        ? dateParam
        : hotelDateKey(await getCurrentBusinessDate());
    const includeWaiting = url.searchParams.get('waiting') === '1';
    const withRevenue = url.searchParams.get('revenue') === '1';
    return serialize(
        await getFoStatusDashboard(session.organizationId, day, { includeWaiting, withRevenue }),
      );
    });
  }
}
