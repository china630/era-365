import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { requestOrganizationId } from '@/lib/request-organization';
import { listMealPlans, listMealPlansForBoard } from '@/lib/services/master-data.service';


@Controller()
@UseGuards(HotelStaffGuard)
export class MasterMealPlansController {
  @Get("api/master/meal-plans")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.MEAL_PLANS_READ);
    let rows;
    try {
      rows = await listMealPlansForBoard(requestOrganizationId());
    } catch {
      rows = await listMealPlans();
    }
    return serialize(rows);
    });
  }
}
