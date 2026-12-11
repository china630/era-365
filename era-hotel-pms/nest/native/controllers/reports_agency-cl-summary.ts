import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { todayBakuYmd } from '@era/satellite-kit/time';
import { listCityLedgerSummary } from '@/lib/services/agency-ledger.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';


@Controller()
@UseGuards(HotelStaffGuard)
export class ReportsAgencyClSummaryController {
  @Get("api/reports/agency-cl-summary")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.REPORTS_READ);
    const params = requestUrl.searchParams;
    const from = new Date(params.get('from') ?? todayBakuYmd());
    const to = new Date(params.get('to') ?? todayBakuYmd());
    to.setHours(23, 59, 59, 999);
    const kind = (params.get('kind') ?? 'ALL').toUpperCase();
    const scoped = kind === 'COMPANY' || kind === 'AGENCY' ? kind : 'ALL';
    return serialize(await listCityLedgerSummary(from, to, scoped));
    });
  }
}
