import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader } from "../../bridge";
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { returnRoomToService } from '@/lib/services/room.service';


@Controller()
@UseGuards(HotelStaffGuard)
export class HousekeepingClosedRoomsIdReturnController {
  @Post("api/housekeeping/closed-rooms/:id/return")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const { id } = httpReq.params;
    return serialize(await returnRoomToService(id, { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } }));
    });
  }
}
