import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { handleOtaCancel } from '@/lib/services/channel.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { requireHotelModule } from '@/lib/hotel-module-gate';
const schema = z
  .object({
    otaReference: z.string().min(1).optional(),
    externalRef: z.string().min(1).optional(),
    reservationId: z.string().uuid().optional(),
  })
  .refine((b) => Boolean(b.otaReference || b.externalRef || b.reservationId), {
    message: 'externalRef, otaReference, or reservationId required',
  });

@Controller()
@UseGuards(HotelStaffGuard)
export class ChannelOtaCancelController {
  @Post("api/channel/ota-cancel")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.CHANNEL_MANAGE);
    await requireHotelModule('hotel_distribution', session.organizationId);
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return serialize(await handleOtaCancel(body));
    });
  }
}
