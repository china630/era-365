import { Controller, HttpCode, Get, Patch, Req, UseGuards } from "@nestjs/common";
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
import { getTourDeparture, updateTourDeparture } from '@/lib/services/tour.service';
import type { TourDepartureStatus } from '@prisma/client';
const patchSchema = z.object({
  agenda: z.string().optional(),
  meetingPoint: z.string().optional(),
  guideName: z.string().nullable().optional(),
  vehicleId: z.string().uuid().nullable().optional(),
  pickupAt: z.string().datetime().optional(),
  returnAt: z.string().datetime().optional(),
  capacity: z.number().int().positive().optional(),
  price: z.number().nonnegative().optional(),
  status: z.enum(['DRAFT', 'OPEN', 'CLOSED', 'DEPARTED', 'CANCELLED']).optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class ToursDeparturesIdController {
  @Get("api/tours/departures/:id")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.TOURS_WRITE);
    await requireHotelModule('hotel_transfers', session.organizationId);
    const { id } = httpReq.params;
    return serialize(await getTourDeparture(id));
    });
  }

  @Patch("api/tours/departures/:id")
  @HttpCode(200)
  patch_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.TOURS_WRITE);
    await requireHotelModule('hotel_transfers', session.organizationId);
    const { id } = httpReq.params;
    const body = patchSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return serialize(
        await updateTourDeparture(id, {
          ...body,
          pickupAt: body.pickupAt ? new Date(body.pickupAt) : undefined,
          returnAt: body.returnAt ? new Date(body.returnAt) : undefined,
          status: body.status as TourDepartureStatus | undefined,
        }),
      );
    });
  }
}
