import { Body, Controller, Delete, Get, HttpCode, Param, Patch, UseGuards } from '@nestjs/common';
import type { SatelliteStaffSessionPayload } from '@era/satellite-kit';
import { z } from 'zod';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { assertPermission } from '@/lib/auth/require';
import { getBuilding, retireBuilding, updateBuilding } from '@/lib/services/building.service';
import { setBuildingServiceStatus } from '@/lib/services/building-status.service';
import { serialize } from '@/lib/serialize';
import { Staff } from '../decorators/staff-session.decorator';
import { HotelStaffGuard } from '../guards/staff.guard';
import { withHotelTenant } from '../tenant';

const patchSchema = z
  .object({
    code: z.string().trim().min(1).max(16).optional(),
    name: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().max(2000).nullish(),
    floorsCount: z.number().int().min(1).max(200).nullish(),
    address: z.string().trim().max(300).nullish(),
    photoUrl: z.string().trim().max(500).nullish(),
    sortOrder: z.number().int().min(0).max(9999).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const statusSchema = z
  .object({
    serviceStatus: z.enum(['ACTIVE', 'OOS', 'OOO']),
    statusReason: z.string().trim().max(240).nullish(),
    statusFrom: ymd.nullish(),
    statusTo: ymd.nullish(),
  })
  .strict();

@Controller()
@UseGuards(HotelStaffGuard)
export class AdminBuildingsIdController {
  @Get('api/admin/buildings/:id')
  @HttpCode(200)
  getOne(@Param('id') id: string, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.SCREEN_SETTINGS);
      return serialize(await getBuilding(id));
    });
  }

  @Patch('api/admin/buildings/:id')
  @HttpCode(200)
  patch(@Param('id') id: string, @Body() body: unknown, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.SCREEN_SETTINGS);
      const parsed = patchSchema.parse(body);
      return serialize(await updateBuilding(id, parsed));
    });
  }

  @Patch('api/admin/buildings/:id/status')
  @HttpCode(200)
  status(@Param('id') id: string, @Body() body: unknown, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.SCREEN_SETTINGS);
      const parsed = statusSchema.parse(body);
      return serialize(await setBuildingServiceStatus(id, parsed));
    });
  }

  @Delete('api/admin/buildings/:id')
  @HttpCode(200)
  remove(@Param('id') id: string, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.SCREEN_SETTINGS);
      return serialize(await retireBuilding(id));
    });
  }
}
