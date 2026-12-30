import { Controller, Get, HttpCode, HttpException, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { getSubscriptionSnapshotInternal } from '@/integration/control-plane-platform.client';


@Controller()
@UseGuards(HotelStaffGuard)
export class PlatformBillingSnapshotController {
  @Get("api/platform/billing-snapshot")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    const organizationId = (session)?.organizationId;
    if (!organizationId) {
      return { skipped: true, reason: 'satellite organizationId not bound' };
    }
    try {
      return await getSubscriptionSnapshotInternal({ organizationId });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "subscription snapshot failed";
      throw new HttpException({ error: message }, 502);
    }
    });
  }
}
