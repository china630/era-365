import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { hotelDateKey } from '@/lib/hotel-calendar';
import { getCurrentBusinessDate } from '@/lib/services/business-date.service';
import { listReservationTimes } from '@/lib/services/reports.service';


@Controller()
@UseGuards(HotelStaffGuard)
export class ReportsReservationTimesController {
  @Get("api/reports/reservation-times")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.REPORTS_READ);
    const url = requestUrl;
    const bizYmd = hotelDateKey(await getCurrentBusinessDate());
    const from = new Date(url.searchParams.get('from') ?? bizYmd);
    const to = new Date(url.searchParams.get('to') ?? bizYmd);
    const guestQ = url.searchParams.get('guest') ?? undefined;
    const agencyQ = url.searchParams.get('agency') ?? undefined;
    return serialize(await listReservationTimes({ from, to, guestQ, agencyQ }));
    });
  }
}
