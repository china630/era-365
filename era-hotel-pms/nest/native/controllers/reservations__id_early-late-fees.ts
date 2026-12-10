import { Controller, Get, HttpCode, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { previewEarlyLateFees } from '@/lib/services/early-late-fees.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';




@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdEarlyLateFeesController {
  @Get("api/reservations/:id/early-late-fees")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_READ);
    const { id } = httpReq.params;
    const q = requestUrl.searchParams;
    return serialize(
      await previewEarlyLateFees(id, {
        checkInTime: q.get('checkInTime') ?? undefined,
        checkOutTime: q.get('checkOutTime') ?? undefined,
      }),
    );
  
    });
    }
}
