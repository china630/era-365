import { Controller, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { requireHotelModule } from '@/lib/hotel-module-gate';
import { createChannel, listChannels } from '@/lib/services/wave-b-master.service';
import { createChannelRateMapping, createChannelRoomMapping } from '@/lib/services/channel.service';
const channelSchema = z.object({ code: z.string().min(1), name: z.string().min(1) });

const roomMappingSchema = z.object({
  channelId: z.string().uuid(),
  roomTypeId: z.string().uuid(),
  otaRoomCode: z.string().min(1).optional(),
});

const rateMappingSchema = z.object({
  channelId: z.string().uuid(),
  ratePlanId: z.string().uuid(),
  roomTypeId: z.string().uuid().optional(),
  otaRateCode: z.string().min(1).optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class ChannelMappingsController {
  @Get("api/channel/mappings")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.CHANNEL_MANAGE);
    await requireHotelModule('hotel_distribution', session.organizationId);
    return serialize(await listChannels());
    });
  }

  @Post("api/channel/mappings")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.CHANNEL_MANAGE);
    await requireHotelModule('hotel_distribution', session.organizationId);
    const body = (httpReq.body == null || httpReq.body === "" ? {} : httpReq.body);
    if (body.channelId && body.ratePlanId) {
      const parsed = rateMappingSchema.parse(body);
      const row = await createChannelRateMapping({
        channelId: parsed.channelId,
        ratePlanId: parsed.ratePlanId,
        roomTypeId: parsed.roomTypeId,
        otaRateCode: parsed.otaRateCode,
      });
      return serialize(row);
    }
    if (body.channelId && body.roomTypeId) {
      const parsed = roomMappingSchema.parse(body);
      const row = await createChannelRoomMapping({
        channelId: parsed.channelId,
        roomTypeId: parsed.roomTypeId,
        otaRoomCode: parsed.otaRoomCode,
      });
      return serialize(row);
    }
    const parsed = channelSchema.parse(body);
    return serialize(await createChannel(parsed));
    });
  }
}
