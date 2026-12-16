import { Controller, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { submitMigrationToRegistry, exportMigrationPayload } from '@/lib/services/tourism-registry.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { requireHotelModule } from '@/lib/hotel-module-gate';


@Controller()
@UseGuards(HotelStaffGuard)
export class MigrationIdSubmitController {
  @Post("api/migration/:id/submit")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.MIGRATION_REG_WRITE);
    await requireHotelModule('hotel_migration_pro', session.organizationId);
    const { id } = httpReq.params;
    return serialize(await submitMigrationToRegistry(id));
    });
  }

  @Get("api/migration/:id/submit")
  @HttpCode(200)
  get_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.MIGRATION_REG_READ);
    await requireHotelModule('hotel_migration_pro', session.organizationId);
    const { id } = httpReq.params;
    return serialize(await exportMigrationPayload(id));
    });
  }
}
