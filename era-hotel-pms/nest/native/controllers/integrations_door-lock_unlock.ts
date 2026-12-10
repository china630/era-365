import { Controller, HttpException, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { getDoorLockAdapter } from '@/lib/integrations/door-lock-adapter';
const bodySchema = z.object({
  roomNumber: z.string(),
  reservationId: z.string().uuid(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class IntegrationsDoorLockUnlockController {
  @Post("api/integrations/door-lock/unlock")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    if (!(session)) throw new HttpException({ error: 'Unauthorized' }, 401);
    const body = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const result = await getDoorLockAdapter().unlockRoom(body);
    return result;
    });
  }
}
