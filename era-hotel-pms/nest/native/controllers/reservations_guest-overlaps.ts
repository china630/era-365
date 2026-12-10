import { Controller, Get, HttpCode, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { stayCheckIn, stayCheckOut } from '@/lib/hotel-calendar';
import { listDraftGuestOverlaps } from '@/lib/services/reservation.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';




@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsGuestOverlapsController {
  @Get("api/reservations/guest-overlaps")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_READ);
    const url = requestUrl;
    const guestId = url.searchParams.get('guestId')?.trim() ?? '';
    const checkIn = url.searchParams.get('checkIn')?.trim() ?? '';
    const checkOut = url.searchParams.get('checkOut')?.trim() ?? '';
    if (!guestId || !checkIn || !checkOut) {
      return [];
    }
    return serialize(await listDraftGuestOverlaps([guestId], stayCheckIn(checkIn), stayCheckOut(checkOut)));
  
    });
    }
}
