import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import type { SatelliteStaffSessionPayload } from '@era/satellite-kit';
import { z } from 'zod';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { assertAnyPermission, assertPermission } from '@/lib/auth/require';
import { createBuilding, listBuildings } from '@/lib/services/building.service';
import { serialize } from '@/lib/serialize';
import { Staff } from '../decorators/staff-session.decorator';
import { HotelStaffGuard } from '../guards/staff.guard';
import { withHotelTenant } from '../tenant';

const createSchema = z
  .object({
    code: z.string().trim().min(1).max(16),
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().max(2000).nullish(),
    floorsCount: z.number().int().min(1).max(200).nullish(),
    address: z.string().trim().max(300).nullish(),
    photoUrl: z.string().trim().max(500).nullish(),
    sortOrder: z.number().int().min(0).max(9999).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

@Controller()
@UseGuards(HotelStaffGuard)
export class AdminBuildingsController {
  @Get('api/admin/buildings')
  @HttpCode(200)
  list(@Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertAnyPermission(session, [
        PERMISSIONS.SCREEN_SETTINGS,
        PERMISSIONS.ROOMS_ADMIN,
        PERMISSIONS.ROOMS_LIST,
        PERMISSIONS.SCREEN_FO,
      ]);
      return serialize(await listBuildings());
    });
  }

  @Post('api/admin/buildings')
  @HttpCode(201)
  create(@Body() body: unknown, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.SCREEN_SETTINGS);
      const parsed = createSchema.parse(body);
      return serialize(await createBuilding(parsed));
    });
  }
}
