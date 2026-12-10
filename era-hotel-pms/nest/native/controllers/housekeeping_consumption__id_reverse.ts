import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { reverseHkConsumption } from '@/lib/services/hk-consumption.service';


@Controller()
@UseGuards(HotelStaffGuard)
export class HousekeepingConsumptionIdReverseController {
  @Post("api/housekeeping/consumption/:id/reverse")
  @HttpCode(201)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const { id } = httpReq.params;
    const saved = await reverseHkConsumption(id);
    return serialize(saved);
    });
  }
}
