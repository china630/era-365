import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { rebuildCheckedOutForOrg, rebuildStay } from '@/lib/services/agency-commission.service';
const schema = z.object({
  reservationId: z.string().min(1).optional(),
  agencyId: z.string().min(1).optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class DistributionAgencyCommissionRebuildController {
  @Post("api/distribution/agency-commission/rebuild")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.AGENCY_COMMISSION_ADMIN);
    const body = schema.parse(((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body) ?? {}));
    if (body.reservationId) {
      return await rebuildStay(body.reservationId);
    }
    return await rebuildCheckedOutForOrg({ agencyId: body.agencyId });
    });
  }
}
