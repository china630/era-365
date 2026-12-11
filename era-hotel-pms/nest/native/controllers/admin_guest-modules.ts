import { Body, Controller, Get, HttpCode, Patch, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import type { SatelliteStaffSessionPayload } from '@era/satellite-kit';
import { z } from 'zod';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { assertPermission } from '@/lib/auth/require';
import { getHotelPolicy, updateHotelPolicy } from '@/lib/services/hotel-policy.service';
import { ensureHotelWebsiteSeed } from '@/lib/services/hotel-website.service';
import { recordHotelAudit } from '@/lib/satellite-audit';
import { Staff } from '../decorators/staff-session.decorator';
import { HotelStaffGuard } from '../guards/staff.guard';
import { withHotelTenant } from '../tenant';
import { nestHeader } from '../../bridge';

const patchSchema = z
  .object({
    onlineCheckInEnabled: z.boolean().optional(),
    clinicCapacityAlarmEnabled: z.boolean().optional(),
    clinicCapacityAlarmThresholdPct: z.number().int().min(1).max(100).optional(),
    hotelWebsiteBuilderEnabled: z.boolean().optional(),
  })
  .strict();

function publicFlags(policy: {
  onlineCheckInEnabled: boolean;
  clinicCapacityAlarmEnabled: boolean;
  clinicCapacityAlarmThresholdPct: number;
  hotelWebsiteBuilderEnabled: boolean;
}) {
  return {
    onlineCheckInEnabled: policy.onlineCheckInEnabled,
    clinicCapacityAlarmEnabled: policy.clinicCapacityAlarmEnabled,
    clinicCapacityAlarmThresholdPct: policy.clinicCapacityAlarmThresholdPct,
    hotelWebsiteBuilderEnabled: policy.hotelWebsiteBuilderEnabled,
    onlineCheckInModule: 'hotel_online_checkin',
    hotelWebsiteModule: 'hotel_website_builder',
  };
}

@Controller()
@UseGuards(HotelStaffGuard)
export class AdminGuestModulesController {
  @Get('api/admin/guest-modules')
  @HttpCode(200)
  getFlags(@Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.SCREEN_SETTINGS);
      return publicFlags(await getHotelPolicy());
    });
  }

  @Patch('api/admin/guest-modules')
  @HttpCode(200)
  patchFlags(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.SCREEN_SETTINGS);
      const body = patchSchema.parse(httpReq.body);
      const before = await getHotelPolicy();
      if (body.hotelWebsiteBuilderEnabled === true && !before.hotelWebsiteBuilderEnabled) {
        await ensureHotelWebsiteSeed();
      }
      const after = await updateHotelPolicy(body);
      await recordHotelAudit(
        {
          userId: session.sub,
          request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
        },
        'HotelPolicy',
        'guest-modules',
        'UPDATE',
        {
          before: publicFlags(before),
          after: publicFlags(after),
        },
      );
      return publicFlags(after);
    });
  }
}
