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
import { createTourDeparture, listTourDepartures } from '@/lib/services/tour.service';
const bodySchema = z.object({
  templateId: z.string().uuid().optional(),
  date: z.string(),
  pickupAt: z.string().datetime(),
  returnAt: z.string().datetime(),
  agenda: z.string().optional(),
  meetingPoint: z.string().optional(),
  guideName: z.string().optional(),
  vehicleId: z.string().uuid().optional(),
  capacity: z.number().int().positive().optional(),
  price: z.number().nonnegative().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class ToursDeparturesController {
  @Get("api/tours/departures")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.TOURS_WRITE);
    await requireHotelModule('hotel_transfers', session.organizationId);
    const url = requestUrl;
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');
    const status = url.searchParams.get('status') ?? undefined;
    return serialize(
        await listTourDepartures({
          from: from ? new Date(from) : undefined,
          to: to ? new Date(to) : undefined,
          status,
        }),
      );
    });
  }

  @Post("api/tours/departures")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.TOURS_WRITE);
    await requireHotelModule('hotel_transfers', session.organizationId);
    const body = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return serialize(
        await createTourDeparture({
          ...body,
          date: new Date(body.date),
          pickupAt: new Date(body.pickupAt),
          returnAt: new Date(body.returnAt),
        }),
      );
    });
  }
}
