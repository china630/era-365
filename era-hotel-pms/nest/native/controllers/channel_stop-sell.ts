import { Controller, HttpCode, Delete, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { createStopSell, listStopSells, removeStopSell } from '@/lib/services/channel.service';
import { maybeAutoPushAfterStopSell } from '@/lib/channel/ota-push.service';
import { requireHotelModule } from '@/lib/hotel-module-gate';
const createSchema = z.object({
  date: z.string().min(1),
  roomTypeId: z.string().uuid().optional(),
  note: z.string().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class ChannelStopSellController {
  @Get("api/channel/stop-sell")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.CHANNEL_MANAGE);
    await requireHotelModule('hotel_distribution', session.organizationId);
    const url = requestUrl;
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');
    const list = await listStopSells(
      from ? new Date(from) : undefined,
      to ? new Date(to) : undefined,
    );
    return serialize(list);
    });
  }

  @Post("api/channel/stop-sell")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.CHANNEL_MANAGE);
    await requireHotelModule('hotel_distribution', session.organizationId);
    const body = createSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const row = await createStopSell({
      date: new Date(body.date),
      roomTypeId: body.roomTypeId,
      note: body.note,
    });
    await maybeAutoPushAfterStopSell();
    return serialize(row);
    });
  }

  @Delete("api/channel/stop-sell")
  @HttpCode(200)
  delete_2(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.CHANNEL_MANAGE);
    await requireHotelModule('hotel_distribution', session.organizationId);
    const id = requestUrl.searchParams.get('id');
    if (!id) throw new Error('id query param required');
    await removeStopSell(id);
    await maybeAutoPushAfterStopSell();
    return { deleted: true };
    });
  }
}
