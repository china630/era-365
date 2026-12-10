import { Controller, HttpException, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { getPersonOpsProfile } from '@era/satellite-kit';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';


@Controller()
@UseGuards(HotelStaffGuard)
export class MdmPersonOpsProfileController {
  @Get("api/mdm/person-ops-profile")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.GUESTS_READ);
    const globalPersonId = requestUrl.searchParams.get('globalPersonId')?.trim();
    if (!globalPersonId) {
      throw new HttpException({ error: 'globalPersonId query parameter is required' }, 400);
    }
    const profile = await getPersonOpsProfile(globalPersonId);
    if (!profile) {
      throw new HttpException({ error: 'MDM profile not found' }, 404);
    }
    return profile;
    });
  }
}
