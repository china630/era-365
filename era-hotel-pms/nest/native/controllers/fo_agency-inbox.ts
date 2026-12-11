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
import { confirmAgencyInboxItem, declineAgencyInboxItem, listAgencyInbox } from '@/lib/services/agency-portal.service';
const actionSchema = z.object({
  reservationId: z.string().uuid(),
  action: z.enum(['confirm', 'decline']),
  reason: z.string().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class FoAgencyInboxController {
  @Get("api/fo/agency-inbox")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.RESERVATIONS_READ);
    await requireHotelModule('hotel_core', session.organizationId);
    return serialize(await listAgencyInbox());
    });
  }

  @Post("api/fo/agency-inbox")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.RESERVATIONS_WRITE);
    await requireHotelModule('hotel_core', session.organizationId);
    const body = actionSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    if (body.action === 'confirm') {
      return serialize(await confirmAgencyInboxItem(body.reservationId));
    }
    return serialize(await declineAgencyInboxItem(body.reservationId, body.reason));
    });
  }
}
