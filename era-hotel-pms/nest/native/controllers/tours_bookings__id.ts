import { Controller, HttpCode, Delete, Req, UseGuards } from "@nestjs/common";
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
import { removeTourBooking } from '@/lib/services/tour.service';
const cancelSchema = z.object({
  reason: z.string().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class ToursBookingsIdController {
  @Delete("api/tours/bookings/:id")
  @HttpCode(200)
  delete_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.TOURS_WRITE);
    await requireHotelModule('hotel_transfers', session.organizationId);
    const { id } = httpReq.params;
    let reason: string | undefined;
    try {
      const body = cancelSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
      reason = body.reason;
    } catch {
      reason = undefined;
    }
    return serialize(await removeTourBooking(id, reason));
    });
  }
}
