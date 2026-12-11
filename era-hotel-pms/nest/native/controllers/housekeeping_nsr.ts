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
import { postNsrDay } from '@/lib/services/hk-nafta.service';
const schema = z.object({
  reservationId: z.string().uuid(),
  roomId: z.string().uuid(),
  date: z.string(),
  clear: z.boolean().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class HousekeepingNsrController {
  @Post("api/housekeeping/nsr")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const result = await postNsrDay(body);
    if ('cleared' in result) {
      return { cleared: true };
    }
    return serialize(result);
    });
  }
}
