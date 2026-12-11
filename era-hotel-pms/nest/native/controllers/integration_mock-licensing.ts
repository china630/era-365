import { Controller, HttpException, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { countActiveNonCrossSystemUsers } from '@/lib/services/hotel-integration-status.service';
import { runWithSatelliteTenant } from '@era/satellite-kit';


@Controller()
@UseGuards(HotelStaffGuard)
export class IntegrationMockLicensingController {
  @Post("api/integration/mock-licensing")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    if (!session) {
      throw Object.assign(new Error('Unauthorized'), { status: 401 });
    }
    const body = ((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body) ?? {});
    const organizationId = String(body.organizationId ?? session.organizationId ?? 'unknown');
    const limit = parseInt(process.env.LICENSING_SEAT_LIMIT ?? '10', 10);

    const seatsUsed = await runWithSatelliteTenant({ organizationId: session.organizationId }, () =>
      countActiveNonCrossSystemUsers(),
    );

    const allowed = seatsUsed < limit;

    return await (async () => { const __status = allowed ? 200 : 403; if (__status !== 200) throw new HttpException({
      allowed,
      organizationId,
      satelliteType: body.satelliteType ?? 'hotel_pms',
      tier: 'Tier1',
      seatsUsed,
      seatsLimit: limit,
      message: allowed
        ? undefined
        : `Quota exceeded (${seatsUsed}/${limit}). Upgrade tier in ERA Finance.`,
    }, __status); return {
      allowed,
      organizationId,
      satelliteType: body.satelliteType ?? 'hotel_pms',
      tier: 'Tier1',
      seatsUsed,
      seatsLimit: limit,
      message: allowed
        ? undefined
        : `Quota exceeded (${seatsUsed}/${limit}). Upgrade tier in ERA Finance.`,
    }; })();
    });
  }
}
