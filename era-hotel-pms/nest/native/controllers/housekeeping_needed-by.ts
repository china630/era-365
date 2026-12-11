import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { todayBakuYmd } from '@era/satellite-kit/time';
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { setNeededByAt } from '@/lib/services/hk-nafta.service';
const schema = z.object({
  roomId: z.string().uuid(),
  date: z.string(),
  time: z.string().regex(/^\d{2}:\d{2}$/),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class HousekeepingNeededByController {
  @Post("api/housekeeping/needed-by")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    if (body.date !== todayBakuYmd()) {
      throw new Error('Cannot edit a floor sheet that is not the business date');
    }
    return serialize(await setNeededByAt(body.roomId, body.date, body.time));
    });
  }
}
