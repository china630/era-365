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
import { saveStayLinenOverride } from '@/lib/services/hk-nafta.service';
const bodySchema = z.object({
  reservationId: z.string().uuid(),
  linenEveryNights: z.number().int().min(1).max(30).nullable(),
  deepEveryNights: z.number().int().min(1).max(30).nullable(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class HousekeepingStayLinenController {
  @Post("api/housekeeping/stay-linen")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const body = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return serialize(
        await saveStayLinenOverride(body.reservationId, body.linenEveryNights, body.deepEveryNights),
      );
    });
  }
}
