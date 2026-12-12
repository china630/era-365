import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { listReservationsForGrid } from '@/lib/services/reservation-full.service';


@Controller()
@UseGuards(HotelStaffGuard)
export class ReportsReservationsGridController {
  @Get("api/reports/reservations-grid")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.RESERVATIONS_READ);
    const params = requestUrl.searchParams;
    const hasNotesRaw = params.get('hasNotes');
    const result = await listReservationsForGrid({
      guestId: params.get('guestId') ?? undefined,
      q: params.get('q') ?? undefined,
      noteQ: params.get('noteQ') ?? undefined,
      status: params.get('status') ?? undefined,
      hasNotes: hasNotesRaw === '1' || hasNotesRaw === 'true',
      page: params.get('page') ? Number(params.get('page')) : undefined,
      pageSize: params.get('pageSize') ? Number(params.get('pageSize')) : undefined,
      dateFrom: params.get('dateFrom') ?? undefined,
      dateTo: params.get('dateTo') ?? undefined,
      queue: params.get('queue') ?? undefined,
      overdue: params.get('overdue') === '1',
      sort: params.get('sort') ?? undefined,
      dir: params.get('dir') === 'desc' ? 'desc' : params.get('dir') === 'asc' ? 'asc' : undefined,
      scope: params.get('scope') ?? undefined,
    });
    return serialize(result);
    });
  }
}
