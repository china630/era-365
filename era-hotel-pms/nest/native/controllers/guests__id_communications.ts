import { Controller, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { createGuestCommunication, listGuestCommunications } from '@/lib/services/guest-crm.service';

const schema = z.object({
  channel: z.enum(['WHATSAPP', 'EMAIL', 'SMS']),
  subject: z.string().optional(),
  body: z.string().min(1),
  recipient: z.string().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class GuestsIdCommunicationsController {
  @Get("api/guests/:id/communications")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.GUESTS_READ);
    const { id } = httpReq.params;
    const channel = requestUrl.searchParams.get('channel') ?? undefined;
    return serialize(await listGuestCommunications(id, channel ?? undefined));
  
    });
    }

  @Post("api/guests/:id/communications")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.GUESTS_WRITE);
    const { id } = httpReq.params;
    const body = schema.parse(httpReq.body);
    return serialize(await createGuestCommunication(id, body));
  
    });
    }
}
