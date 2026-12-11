import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { requireHotelModule } from '@/lib/hotel-module-gate';
import { getMigrationPrefill } from '@/lib/services/migration-registration.service';


@Controller()
@UseGuards(HotelStaffGuard)
export class MigrationRegistrationsIdPrefillController {
  @Get("api/migration/registrations/:id/prefill")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.MIGRATION_REG_READ);
    await requireHotelModule('hotel_migration_pro', session.organizationId);
    const { id } = httpReq.params;
    return serialize(await getMigrationPrefill(id));
    });
  }
}
