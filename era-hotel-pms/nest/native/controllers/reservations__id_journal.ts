import { Controller, Get, HttpCode, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { assertPermission } from '@/lib/auth/require';
import { sessionHasHotelPermission } from '@/lib/auth/permission-check';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { listReservationJournal } from '@/lib/reservation-audit';




@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdJournalController {
  @Get("api/reservations/:id/journal")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_READ);
    const { id } = httpReq.params;
    const url = requestUrl;
    const includeIp = Boolean(
      session && sessionHasHotelPermission(session, PERMISSIONS.SCREEN_SETTINGS),
    );
    const journal = await listReservationJournal(id, {
      includeIp,
      section: url.searchParams.get('section') ?? undefined,
      source: url.searchParams.get('source') ?? undefined,
    });
    return journal;
  
    });
    }
}
