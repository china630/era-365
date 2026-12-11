import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { listAgencies } from '@/lib/services/agency-ledger.service';
import { assertAnyPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { sessionHasHotelPermission } from '@/lib/auth/permission-check';


@Controller()
@UseGuards(HotelStaffGuard)
export class AgenciesController {
  @Get("api/agencies")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertAnyPermission(session, [
      PERMISSIONS.REPORTS_READ,
      PERMISSIONS.BOOKING_AGENCY_PICK,
      PERMISSIONS.SCREEN_DISTRIBUTION,
    ]);
    const rows = await listAgencies();
    const fullLedger = sessionHasHotelPermission(
      {
        login: session!.login,
        email: session!.email,
        role: session!.role,
        permissions: session!.permissions,
        isOwner: session!.isOwner,
      },
      PERMISSIONS.REPORTS_READ,
    );
    const payload = fullLedger
      ? rows
      : rows
          .filter((row) => row.active)
          .map((row) => ({ id: row.id, code: row.code, name: row.name, active: row.active }));
    return serialize(payload);
    });
  }
}
