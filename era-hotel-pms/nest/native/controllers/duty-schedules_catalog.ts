import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { assertPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { listCatalog } from "@/lib/duty-schedules/duty-schedule.service";


@Controller()
@UseGuards(HotelStaffGuard)
export class DutySchedulesCatalogController {
  @Get("api/duty-schedules/catalog")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.DUTY_SCHEDULES_MANAGE);
    return await listCatalog();
    });
  }
}
