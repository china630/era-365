import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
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
import { addTourBooking } from '@/lib/services/tour.service';
const bodySchema = z.object({
  reservationId: z.string().uuid(),
  notes: z.string().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class ToursDeparturesIdBookingsController {
  @Post("api/tours/departures/:id/bookings")
  @HttpCode(201)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.TOURS_WRITE);
    await requireHotelModule('hotel_transfers', session.organizationId);
    const { id } = httpReq.params;
    const body = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return serialize(await addTourBooking({ departureId: id, ...body }));
    });
  }
}
