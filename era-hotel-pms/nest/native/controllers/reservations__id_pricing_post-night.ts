import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { postRoomNight } from '@/lib/services/reservation-pricing.service';

const schema = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });


@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdPricingPostNightController {
  @Post("api/reservations/:id/pricing/post-night")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_WRITE);
    const { id } = httpReq.params;
    const body = schema.parse(httpReq.body);
    return serialize(await postRoomNight(id, body.date));
  
    });
    }
}
