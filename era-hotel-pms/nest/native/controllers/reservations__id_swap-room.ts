import { Controller, HttpCode, HttpException, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { swapReservationRooms } from '@/lib/services/swap-rooms.service';
import { isClassSettlement } from '@/lib/room-move-settlement';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { nestHeader } from "../../bridge";




@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdSwapRoomController {
  @Post("api/reservations/:id/swap-room")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  try {
    assertPermission(session, PERMISSIONS.RESERVATIONS_WRITE);
    const { id } = httpReq.params;
    const body = (httpReq.body == null || httpReq.body === '' ? {} : httpReq.body) as {
      otherReservationId?: string;
      settlementA?: string;
      settlementB?: string;
    };
    if (!body.otherReservationId) {
      throw new HttpException({ error: 'otherReservationId is required' }, 400);
    }
    const result = await swapReservationRooms(id, body.otherReservationId, {
      actorUserId: session?.sub,
      request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
      settlementA: isClassSettlement(body.settlementA) ? body.settlementA : null,
      settlementB: isClassSettlement(body.settlementB) ? body.settlementB : null,
    });
    return serialize(result);
  } catch (err) {
    const status = (err as Error & { status?: number }).status;
    if (status === 409) {
      throw new HttpException({ error: err instanceof Error ? err.message : 'Conflict' }, 409);
    }
    throw err;
  }

    });
    }
}
