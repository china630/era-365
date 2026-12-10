import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { submitCommissionBatch } from '@/lib/services/agency-commission.service';


@Controller()
@UseGuards(HotelStaffGuard)
export class DistributionAgencyCommissionBatchesIdSubmitController {
  @Post("api/distribution/agency-commission/batches/:id/submit")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.AGENCY_COMMISSION_ADMIN);
    const { id } = httpReq.params;
    return await submitCommissionBatch(id);
    });
  }
}
