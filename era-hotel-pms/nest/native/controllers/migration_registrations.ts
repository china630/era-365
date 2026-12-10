import { Controller, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { requireHotelModule } from '@/lib/hotel-module-gate';
import { createMigrationRegistration } from '@/lib/services/migration-registration.service';
import { listMigrationRegistrations } from '@/lib/services/tourism-registry.service';
const createSchema = z.object({
  guestId: z.string().uuid(),
  reservationId: z.string().uuid().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class MigrationRegistrationsController {
  @Get("api/migration/registrations")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.MIGRATION_REG_READ);
    await requireHotelModule('hotel_migration_pro', session.organizationId);
    const rows = await listMigrationRegistrations();
    return serialize(rows);
    });
  }

  @Post("api/migration/registrations")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.MIGRATION_REG_WRITE);
    await requireHotelModule('hotel_migration_pro', session.organizationId);
    const body = createSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const row = await createMigrationRegistration(body);
    return serialize(row);
    });
  }
}
