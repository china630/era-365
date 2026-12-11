import { Controller, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { assertAnyPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { listMissedRoomNights, postMissedRoomNights } from '@/lib/services/missed-room-nights.service';




@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdMissedNightsController {
  @Get("api/reservations/:id/missed-nights")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertAnyPermission(session, [PERMISSIONS.FOLIO_CHARGE, PERMISSIONS.NIGHT_AUDIT_RUN]);
    const { id } = httpReq.params;
    return serialize(await listMissedRoomNights(id));
  
    });
    }

  @Post("api/reservations/:id/missed-nights")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertAnyPermission(session, [PERMISSIONS.FOLIO_CHARGE, PERMISSIONS.NIGHT_AUDIT_RUN]);
    const { id } = httpReq.params;
    return serialize(await postMissedRoomNights(id, session?.sub));
  
    });
    }
}
