import { Controller, HttpException, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { hotelDateKey } from '@/lib/hotel-calendar';
import { getCurrentBusinessDate } from '@/lib/services/business-date.service';
import { listCashJournal } from '@/lib/services/cash-desk.service';


@Controller()
@UseGuards(HotelStaffGuard)
export class FrontCashJournalController {
  @Get("api/front-cash/journal")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.FOLIO_READ);
    const url = requestUrl;
    const date =
      url.searchParams.get('date') ||
      url.searchParams.get('from') ||
      hotelDateKey(await getCurrentBusinessDate());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new HttpException({ error: 'Invalid date' }, 400);
    }
    const lines = await listCashJournal({
      businessDate: date,
      cashPoint: url.searchParams.get('cashPoint'),
      tender: url.searchParams.get('tender'),
    });
    return serialize({ date, lines });
    });
  }
}
