import { Controller, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { addReservationPackage, listReservationPackages } from '@/lib/services/reservation-submodals.service';

const schema = z.object({
  packageCode: z.string(),
  packageName: z.string(),
  amount: z.number(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdPackagesController {
  @Get("api/reservations/:id/packages")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_READ);
    const { id } = httpReq.params;
    return serialize(await listReservationPackages(id));
  
    });
    }

  @Post("api/reservations/:id/packages")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_WRITE);
    const { id } = httpReq.params;
    const body = schema.parse(httpReq.body);
    return serialize(await addReservationPackage(id, body));
  
    });
    }
}
