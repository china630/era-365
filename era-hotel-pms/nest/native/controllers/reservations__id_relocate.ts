import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { isClassSettlement, requestRoomMove } from '@/lib/services/room-move-request.service';
import { nestHeader } from "../../bridge";

const schema = z.object({
  roomId: z.string().uuid(),
  reason: z.string().optional(),
  reasonCode: z.string().optional(),
  compUpgrade: z.boolean().optional(),
  givenRoomTypeId: z.string().uuid().nullable().optional(),
  settlement: z.enum(['HOTEL', 'GUEST_PAY', 'HOTEL_REFUND', 'GUEST_CHEAPER']).optional(),
  effectiveDate: z.string().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdRelocateController {
  @Post("api/reservations/:id/relocate")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_WRITE);
    const { id } = httpReq.params;
    const body = schema.parse(httpReq.body);
    const settlement = body.settlement ?? (body.compUpgrade ? 'HOTEL' : undefined);
    const result = await requestRoomMove(id, body.roomId, {
      effectiveDate: body.effectiveDate,
      reasonCode: body.reasonCode ?? body.reason,
      settlement: isClassSettlement(settlement) ? settlement : null,
      actorUserId: session?.sub,
      request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
    });
    return result;
  
    });
    }
}
