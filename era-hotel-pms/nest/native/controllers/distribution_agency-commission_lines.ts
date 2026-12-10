import { Controller, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { todayBakuYmd } from '@era/satellite-kit/time';
import { z } from 'zod';
import { assertAnyPermission, assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { listCommissionLines, markLinesReady } from '@/lib/services/agency-commission.service';
import type { AgencyCommissionLineStatus } from '@prisma/client';
const readySchema = z.object({
  lineIds: z.array(z.string().min(1)).min(1),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class DistributionAgencyCommissionLinesController {
  @Get("api/distribution/agency-commission/lines")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertAnyPermission(session, [
      PERMISSIONS.REPORTS_READ,
      PERMISSIONS.SCREEN_DISTRIBUTION,
    ]);
    const url = requestUrl;
    const from = url.searchParams.get('from') ?? todayBakuYmd();
    const to = url.searchParams.get('to') ?? from;
    const agencyId = url.searchParams.get('agencyId') ?? undefined;
    const status = (url.searchParams.get('status') ?? undefined) as
      | AgencyCommissionLineStatus
      | undefined;
    return await listCommissionLines({ agencyId, fromYmd: from, toYmd: to, status });
    });
  }

  @Post("api/distribution/agency-commission/lines")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.AGENCY_COMMISSION_ADMIN);
    const body = readySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return await markLinesReady(body.lineIds);
    });
  }
}
