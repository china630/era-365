import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { assertPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { requestOrganizationId } from "@/lib/request-organization";
import { fetchWorkforcePicker } from "@/lib/duty-schedules/picker";


@Controller()
@UseGuards(HotelStaffGuard)
export class HousekeepingPersonnelController {
  @Get("api/housekeeping/personnel")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const orgId = requestOrganizationId();
    const picker = await fetchWorkforcePicker(orgId);
    const items = picker.items.map((item) => ({
      id: item.id,
      globalPersonId: item.globalPersonId,
      name: item.name,
      orgUnitId: item.orgUnitId,
      orgUnitName: item.orgUnitName,
      positionId: item.positionId,
      positionName: item.positionName,
    }));
    return { items, unavailable: picker.unavailable };
    });
  }
}
