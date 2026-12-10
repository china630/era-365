import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { todayBakuYmd } from '@era/satellite-kit/time';
import { serialize } from '@/lib/serialize';
import { getAgencyLedger } from '@/lib/services/agency-ledger.service';
import { dispatchCityLedgerSnapshot } from '@/lib/integration/event-dispatcher';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';


@Controller()
@UseGuards(HotelStaffGuard)
export class AgenciesIdLedgerController {
  @Get("api/agencies/:id/ledger")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.REPORTS_READ);
    const { id } = httpReq.params;
    const url = requestUrl;
    const fromStr = url.searchParams.get('from') ?? todayBakuYmd();
    const toStr = url.searchParams.get('to') ?? fromStr;
    const from = new Date(fromStr);
    const to = new Date(toStr);
    to.setHours(23, 59, 59, 999);
    const ledger = await getAgencyLedger(id, from, to);
    if (url.searchParams.get('dispatch') === 'true') {
      void dispatchCityLedgerSnapshot(id, toStr).catch(console.error);
    }
    return serialize(ledger);
    });
  }
}
