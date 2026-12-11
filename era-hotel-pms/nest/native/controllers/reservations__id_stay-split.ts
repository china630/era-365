import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { splitStayFromDate } from '@/lib/services/stay-slice.service';
import { isClassSettlement, requestRoomMove } from '@/lib/services/room-move-request.service';
import { getReservationFull } from '@/lib/services/reservation-full.service';
import { serialize } from '@/lib/serialize';
import { nestHeader } from "../../bridge";

const schema = z.object({
  fromDate: z.string().min(8),
  roomTypeId: z.string().uuid(),
  roomId: z.string().uuid().nullable().optional(),
  settlement: z.enum(['HOTEL', 'GUEST_PAY', 'HOTEL_REFUND', 'GUEST_CHEAPER']).optional(),
  reasonCode: z.string().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdStaySplitController {
  @Post("api/reservations/:id/stay-split")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_WRITE);
    const { id } = httpReq.params;
    const body = schema.parse(httpReq.body);
    if (body.roomId) {
      const result = await requestRoomMove(id, body.roomId, {
        effectiveDate: body.fromDate.slice(0, 10),
        settlement: isClassSettlement(body.settlement) ? body.settlement : null,
        reasonCode: body.reasonCode,
        actorUserId: session?.sub,
        request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
      });
      return serialize({ ...(await getReservationFull(id)), movePending: result.pending });
    }
    await splitStayFromDate({
      reservationId: id,
      fromDate: new Date(`${body.fromDate.slice(0, 10)}T12:00:00.000Z`),
      roomTypeId: body.roomTypeId,
      roomId: null,
      actorUserId: session?.sub,
    });
    return serialize(await getReservationFull(id));
  
    });
    }
}
