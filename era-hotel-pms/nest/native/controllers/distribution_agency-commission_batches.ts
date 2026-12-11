import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { todayBakuYmd } from '@era/satellite-kit/time';
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { createCommissionBatch } from '@/lib/services/agency-commission.service';
const schema = z.object({
  agencyId: z.string().min(1),
  periodFrom: z.string().min(8).optional(),
  periodTo: z.string().min(8).optional(),
  lineIds: z.array(z.string().min(1)).optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class DistributionAgencyCommissionBatchesController {
  @Post("api/distribution/agency-commission/batches")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.AGENCY_COMMISSION_ADMIN);
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const from = body.periodFrom ?? todayBakuYmd();
    const to = body.periodTo ?? from;
    const batch = await createCommissionBatch({
      agencyId: body.agencyId,
      periodFromYmd: from,
      periodToYmd: to,
      lineIds: body.lineIds,
    });
    return serialize(batch);
    });
  }
}
