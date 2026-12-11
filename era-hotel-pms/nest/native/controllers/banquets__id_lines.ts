import { Controller, HttpCode, Delete, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { addEventOrderLine, deleteEventOrderLine, listEventOrderLines } from '@/lib/services/event-order.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { requireHotelModule } from '@/lib/hotel-module-gate';
import { assertActiveHotelLookupCode } from '@/lib/services/master-data.service';
const createSchema = z.object({
  kind: z.string().trim().min(1).max(40).optional(),
  description: z.string().min(1),
  quantity: z.number().positive(),
  unitPrice: z.number().nonnegative(),
  revenueCodeId: z.string().uuid().optional(),
  notes: z.string().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class BanquetsIdLinesController {
  @Get("api/banquets/:id/lines")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.BANQUETS_READ);
    await requireHotelModule('hotel_banquets', session.organizationId);
    const { id } = httpReq.params;
    return serialize(await listEventOrderLines(id));
    });
  }

  @Post("api/banquets/:id/lines")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.BANQUETS_WRITE);
    await requireHotelModule('hotel_banquets', session.organizationId);
    const { id } = httpReq.params;
    const body = createSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    if (body.kind) await assertActiveHotelLookupCode('EVENT_LINE_KIND', body.kind);
    return serialize(await addEventOrderLine({ ...body, banquetEventId: id }));
    });
  }

  @Delete("api/banquets/:id/lines")
  @HttpCode(200)
  delete_2(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.BANQUETS_WRITE);
    await requireHotelModule('hotel_banquets', session.organizationId);
    const url = requestUrl;
    const lineId = url.searchParams.get('lineId');
    if (!lineId) throw new Error('lineId query param required');
    await deleteEventOrderLine(lineId);
    return { deleted: true };
    });
  }
}
