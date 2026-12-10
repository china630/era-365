import { Controller, HttpCode, HttpException, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { admitGuestToClinic, revokeGuestClinicAdmit } from '@/lib/services/clinic-admit.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';




@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdPaxPaxIdClinicAdmitController {
  @Post("api/reservations/:id/pax/:paxId/clinic-admit")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  try {
    assertPermission(session, PERMISSIONS.RESERVATIONS_CHECKIN);
    const { id, paxId } = httpReq.params;
    const body = ((httpReq.body == null || httpReq.body === '' ? {} : httpReq.body)) as { admit?: boolean };
    const result = body.admit === false
      ? await revokeGuestClinicAdmit(id, paxId)
      : await admitGuestToClinic(id, paxId);
    return serialize(result);
  } catch (err) {
    const status = (err as Error & { status?: number; code?: string }).status;
    const code = (err as { code?: string }).code;
    if (status === 404 || status === 409) {
      const message = err instanceof Error ? err.message : 'Conflict';
      if (code) throw new HttpException({ error: message, code }, ( { status }).status ?? 200);
      throw new HttpException({ error: message }, status);
    }
    throw err;
  }

    });
    }
}
