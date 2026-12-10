import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { listReservationFolioBalances, type FolioBalanceTab } from '@/lib/services/folio-balances.service';
const TABS: FolioBalanceTab[] = [
  'inHouse',
  'inHouseBalanced',
  'inHouseGuestBalanced',
  'reservation',
];

@Controller()
@UseGuards(HotelStaffGuard)
export class FrontCashFolioBalancesController {
  @Get("api/front-cash/folio-balances")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.FOLIO_READ);
    const url = requestUrl;
    const tabRaw = url.searchParams.get('tab') ?? 'inHouse';
    const tab = (TABS.includes(tabRaw as FolioBalanceTab) ? tabRaw : 'inHouse') as FolioBalanceTab;
    return serialize(
        await listReservationFolioBalances(tab, {
          q: url.searchParams.get('q') ?? undefined,
          dateFrom: url.searchParams.get('dateFrom') ?? undefined,
          dateTo: url.searchParams.get('dateTo') ?? undefined,
        }),
      );
    });
  }
}
