import { Controller, Get, HttpCode, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { listArrivals } from '@/lib/services/reservation.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';




@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsArrivalsController {
  @Get("api/reservations/arrivals")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_READ);
    const params = requestUrl.searchParams;
    const dateFrom = params.get('dateFrom') ?? params.get('date');
    const dateTo = params.get('dateTo') ?? dateFrom;
    const arrivals = await listArrivals(dateFrom ?? new Date(), dateTo ?? dateFrom ?? new Date());
    return serialize(arrivals);
  
    });
    }
}
