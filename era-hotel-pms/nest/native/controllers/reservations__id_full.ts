import { Controller, Get, HttpCode, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { getReservationFull, patchReservationFull } from '@/lib/services/reservation-full.service';
import { collectStayOperationalGaps } from '@/lib/services/stay-operational-readiness.service';
import { reservationFullPatchSchema } from '@/lib/reservation-full-patch.schema';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { resolveRestrictionOverride } from '@/lib/auth/restriction-override';
import { nestHeader } from "../../bridge";




@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdFullController {
  @Get("api/reservations/:id/full")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_READ);
    const { id } = httpReq.params;
    return serialize(await getReservationFull(id));
  
    });
    }

  @Patch("api/reservations/:id/full")
  @HttpCode(200)
  patch_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_WRITE);
    const { id } = httpReq.params;
    const body = reservationFullPatchSchema.parse(httpReq.body);
    const full = await patchReservationFull(id, {
      ...body,
      restrictionOverride: resolveRestrictionOverride(session, body.restrictionOverride),
      audit: { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
    });
    const operationalGaps = await collectStayOperationalGaps(id);
    return serialize({ ...full, operationalGaps });
  
    });
    }
}
