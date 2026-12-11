import { Controller, HttpException, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { fetchClinicCapacitySummary } from '@/lib/integration/clinic-capacity-client';


@Controller()
@UseGuards(HotelStaffGuard)
export class ClinicCapacityController {
  @Get("api/clinic/capacity")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    if (!session) throw new HttpException({ error: 'Unauthorized' }, 401);
    const url = requestUrl;
    const date = url.searchParams.get('date');
    const ref = date ? new Date(date) : new Date();
    const summary = await fetchClinicCapacitySummary(session.organizationId, ref);
    if (!summary) {
      return { riskLevel: 'ok', bookingAllowed: true, configured: false };
    }
    return { ...summary, configured: true };
    });
  }
}
