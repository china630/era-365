import { Controller, HttpCode, Patch, Req, UseGuards } from "@nestjs/common";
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
import { updateFleetVehicle } from '@/lib/services/fleet.service';
const patchSchema = z.object({
  brand: z.string().optional(),
  licensePlate: z.string().optional(),
  driverName: z.string().nullable().optional(),
  driverPhone: z.string().nullable().optional(),
  maxSeats: z.number().int().positive().optional(),
  active: z.boolean().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class FleetVehiclesIdController {
  @Patch("api/fleet/vehicles/:id")
  @HttpCode(200)
  patch_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.FLEET_WRITE);
    await requireHotelModule('hotel_transfers', session.organizationId);
    const { id } = httpReq.params;
    const body = patchSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return serialize(await updateFleetVehicle(id, body));
    });
  }
}
