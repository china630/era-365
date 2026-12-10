import { Controller, HttpCode, HttpException, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { departGuestFromStay } from '@/lib/services/depart-guest.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { nestHeader } from "../../bridge";




@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdPaxPaxIdDepartController {
  @Post("api/reservations/:id/pax/:paxId/depart")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  try {
    assertPermission(session, PERMISSIONS.RESERVATIONS_CHECKOUT);
    const { id, paxId } = httpReq.params;
    const body = ((httpReq.body == null || httpReq.body === '' ? {} : httpReq.body)) as {
      departedAt?: string;
      folioMode?: 'LEAVE_ON_PRIMARY' | 'CLOSE_PERSONAL';
    };
    const result = await departGuestFromStay(id, paxId, {
      departedAt: body.departedAt ? new Date(body.departedAt) : undefined,
      folioMode: body.folioMode,
      audit: { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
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
