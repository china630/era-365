import { Controller, HttpCode, Delete, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { addEventResourceBooking, deleteEventResourceBooking } from '@/lib/services/event-order.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { requireHotelModule } from '@/lib/hotel-module-gate';
const createSchema = z.object({
  saloonId: z.string().uuid().optional(),
  posResourceId: z.string().uuid().optional(),
  label: z.string().optional(),
  startAt: z.coerce.date(),
  endAt: z.coerce.date(),
  notes: z.string().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class BanquetsIdResourcesController {
  @Post("api/banquets/:id/resources")
  @HttpCode(201)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.BANQUETS_WRITE);
    await requireHotelModule('hotel_banquets', session.organizationId);
    const { id } = httpReq.params;
    const body = createSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return serialize(await addEventResourceBooking({ ...body, banquetEventId: id }));
    });
  }

  @Delete("api/banquets/:id/resources")
  @HttpCode(200)
  delete_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.BANQUETS_WRITE);
    await requireHotelModule('hotel_banquets', session.organizationId);
    const url = requestUrl;
    const bookingId = url.searchParams.get('bookingId');
    if (!bookingId) throw new Error('bookingId query param required');
    await deleteEventResourceBooking(bookingId);
    return { deleted: true };
    });
  }
}
