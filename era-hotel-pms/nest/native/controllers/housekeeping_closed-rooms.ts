import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { assertAnyPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { listClosedRooms } from '@/lib/services/wave-b-master.service';


@Controller()
@UseGuards(HotelStaffGuard)
export class HousekeepingClosedRoomsController {
  @Get("api/housekeeping/closed-rooms")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertAnyPermission(session, [PERMISSIONS.ROOMS_STATUS, PERMISSIONS.HOUSEKEEPING_MANAGE]);
    return serialize(await listClosedRooms());
    });
  }
}
