import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { restoreReservation } from '@/lib/services/reservation.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { nestHeader } from "../../bridge";

const schema = z.object({
  roomTypeId: z.string().uuid().optional(),
  roomId: z.string().uuid().nullable().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdRestoreController {
  @Post("api/reservations/:id/restore")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_WRITE);
    const { id } = httpReq.params;
    const body = schema.parse((httpReq.body == null || httpReq.body === '' ? {} : httpReq.body));
    const reservation = await restoreReservation(id, {
      ...body,
      audit: { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
    });
    return serialize(reservation);
  
    });
    }
}
