import { Controller, HttpCode, HttpException, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { moveGuestBetweenStays } from '@/lib/services/move-guest.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';




@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdPaxPaxIdMoveController {
  @Post("api/reservations/:id/pax/:paxId/move")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  try {
    assertPermission(session, PERMISSIONS.RESERVATIONS_WRITE);
    const { id, paxId } = httpReq.params;
    const body = (httpReq.body == null || httpReq.body === '' ? {} : httpReq.body) as {
      toReservationId?: string;
      effectiveDate?: string;
    };
    if (!body.toReservationId) {
      throw new HttpException({ error: 'toReservationId is required' }, 400);
    }
    const result = await moveGuestBetweenStays(id, paxId, body.toReservationId, {
      effectiveDate: body.effectiveDate ? new Date(body.effectiveDate) : undefined,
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
