import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { getPendingSummary } from '@/lib/services/settlement-hub.service';


@Controller()
@UseGuards(HotelStaffGuard)
export class SettlementPendingSummaryController {
  @Get("api/settlement/pending/summary")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.NIGHT_AUDIT_RUN);
    const summary = await getPendingSummary();
    return serialize(summary);
    });
  }
}
