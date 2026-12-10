import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { bakuCivilUtcDate, todayBakuYmd } from '@era/satellite-kit/time';
import { addHotelDays } from '@/lib/hotel-calendar';
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { pushChannelAvailability } from '@/lib/channel/ota-push.service';
import { requireHotelModule } from '@/lib/hotel-module-gate';


@Controller()
@UseGuards(HotelStaffGuard)
export class ChannelSyncPushController {
  @Post("api/channel/sync/push")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.CHANNEL_MANAGE);
    await requireHotelModule('hotel_distribution', session.organizationId);

    const body = z
      .object({
        from: z.string().optional(),
        to: z.string().optional(),
      })
      .parse(((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body) ?? {}));

    const from = bakuCivilUtcDate(body.from ?? todayBakuYmd());
    const to = bakuCivilUtcDate(body.to ?? addHotelDays(todayBakuYmd(), 14));

    return serialize(await pushChannelAvailability(from, to));
    });
  }
}
