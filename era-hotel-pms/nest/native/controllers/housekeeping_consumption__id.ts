import { Controller, HttpCode, Delete, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { deleteHkConsumption } from '@/lib/services/hk-consumption.service';


@Controller()
@UseGuards(HotelStaffGuard)
export class HousekeepingConsumptionIdController {
  @Delete("api/housekeeping/consumption/:id")
  @HttpCode(200)
  delete_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const { id } = httpReq.params;
    await deleteHkConsumption(id);
    return { ok: true };
    });
  }
}
