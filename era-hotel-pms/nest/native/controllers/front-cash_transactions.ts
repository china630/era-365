import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { bakuCivilUtcDate } from '@era/satellite-kit/time';
import { hotelDateKey } from '@/lib/hotel-calendar';
import { getCurrentBusinessDate } from '@/lib/services/business-date.service';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { listFrontCashJournal } from '@/lib/services/front-cash-transactions.service';
function dayStart(iso: string) {
  return bakuCivilUtcDate(iso);
}

@Controller()
@UseGuards(HotelStaffGuard)
export class FrontCashTransactionsController {
  @Get("api/front-cash/transactions")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.FOLIO_READ);
    const url = requestUrl;
    const today = hotelDateKey(await getCurrentBusinessDate());
    const from = dayStart(url.searchParams.get('from') ?? today);
    const to = dayStart(url.searchParams.get('to') ?? today);
    const cashShiftId = url.searchParams.get('cashShiftId') ?? undefined;
    return serialize(await listFrontCashJournal({ from, to, cashShiftId }));
    });
  }
}
