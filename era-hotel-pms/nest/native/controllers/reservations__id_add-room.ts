import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { addRoomStayFromReservation } from '@/lib/services/booking-stays.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { nestHeader } from "../../bridge";

type Ctx = { params: Promise<{ id: string }> };

/** POST — ensure Booking group, then clone a sibling RoomStay. */


@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdAddRoomController {
  @Post("api/reservations/:id/add-room")
  @HttpCode(201)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_WRITE);
    const { id } = httpReq.params;
    z.string().uuid().parse(id);
    const stay = await addRoomStayFromReservation(id, {
      userId: session?.sub,
      request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
    });
    return serialize(stay);
  
    });
    }
}
