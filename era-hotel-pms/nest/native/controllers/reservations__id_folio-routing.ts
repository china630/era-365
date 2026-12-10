import { Controller, Get, HttpCode, Put, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { getReservationFolioRouting, upsertReservationFolioRouting } from '@/lib/services/reservation-submodals.service';

const putSchema = z.object({
  overrides: z.array(
    z.object({
      revenueCodeId: z.string().uuid(),
      targetFolioType: z.enum(['GUEST', 'COMPANY', 'AGENCY']),
    }),
  ),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdFolioRoutingController {
  @Get("api/reservations/:id/folio-routing")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.FOLIO_READ);
    const { id } = httpReq.params;
    return serialize(await getReservationFolioRouting(id));
  
    });
    }

  @Put("api/reservations/:id/folio-routing")
  @HttpCode(200)
  put_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.FOLIO_CHARGE);
    const { id } = httpReq.params;
    const body = putSchema.parse(httpReq.body);
    return serialize(await upsertReservationFolioRouting(id, body.overrides));
  
    });
    }
}
