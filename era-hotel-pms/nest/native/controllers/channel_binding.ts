import { Controller, HttpException, HttpCode, Get, Put, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { requireHotelModule } from '@/lib/hotel-module-gate';
import { getChannelManagerBinding, isBindingPoolUnavailable, upsertChannelManagerBinding } from '@/lib/channel/channel-manager-binding.service';
const upsertSchema = z.object({
  provider: z.enum(['off', 'stub', 'webhook', 'channex']).optional(),
  channexPropertyId: z.string().nullable().optional(),
  propertyType: z.enum(['hotel', 'vacation_rental']).optional(),
  live: z.boolean().optional(),
  ibeAllowedOrigins: z.array(z.string()).optional(),
  webhookSecret: z.string().nullable().optional(),
  rotateIbeKey: z.boolean().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class ChannelBindingController {
  @Get("api/channel/binding")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.CHANNEL_MANAGE);
    await requireHotelModule('hotel_distribution', session.organizationId);
    const binding = await getChannelManagerBinding();
    return binding ?? {
        organizationId: null,
        provider: 'off',
        channexPropertyId: null,
        propertyType: 'hotel',
        live: false,
        ibePublishableKey: null,
        ibeAllowedOrigins: [],
        hasWebhookSecret: false,
      };
    });
  }

  @Put("api/channel/binding")
  @HttpCode(200)
  put_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  try {
    assertPermission(session, PERMISSIONS.CHANNEL_MANAGE);
    await requireHotelModule('hotel_distribution', session.organizationId);
    const body = upsertSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const binding = await upsertChannelManagerBinding(body);
    return binding;
  } catch (err) {
    if (isBindingPoolUnavailable(err)) {
      throw new HttpException({ error: 'Organization registry unavailable' }, 503);
    }
    throw err;
  }
    });
  }
}
