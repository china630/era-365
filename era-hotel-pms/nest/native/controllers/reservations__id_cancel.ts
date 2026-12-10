import { Controller, HttpCode, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { cancelReservation } from '@/lib/services/reservation.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { nestHeader } from "../../bridge";

const schema = z.object({
  noShow: z.boolean().optional(),
  reason: z.string().trim().max(500).optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdCancelController {
  @Patch("api/reservations/:id/cancel")
  @HttpCode(200)
  patch_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_CANCEL);
    const { id } = httpReq.params;
    const body = schema.parse((httpReq.body == null || httpReq.body === '' ? {} : httpReq.body));
    const reservation = await cancelReservation(id, body.noShow, body.reason, {
      userId: session?.sub,
      request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
    });
    return serialize(reservation);
  
    });
    }
}
