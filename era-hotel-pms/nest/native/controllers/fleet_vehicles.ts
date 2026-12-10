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
import { createFleetVehicle, listFleetVehicles } from '@/lib/services/fleet.service';
const bodySchema = z.object({
  code: z.string().min(1),
  brand: z.string().min(1),
  licensePlate: z.string().min(1),
  driverName: z.string().optional(),
  driverPhone: z.string().optional(),
  maxSeats: z.number().int().positive(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class FleetVehiclesController {
  @Get("api/fleet/vehicles")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.FLEET_WRITE);
    await requireHotelModule('hotel_transfers', session.organizationId);
    return serialize(await listFleetVehicles());
    });
  }

  @Post("api/fleet/vehicles")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.FLEET_WRITE);
    await requireHotelModule('hotel_transfers', session.organizationId);
    const body = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return serialize(await createFleetVehicle(body));
    });
  }
}
