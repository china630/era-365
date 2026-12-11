import { Body, Controller, Get, HttpCode, Put, UseGuards } from '@nestjs/common';
import type { SatelliteStaffSessionPayload } from '@era/satellite-kit';
import { z } from 'zod';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { assertPermission } from '@/lib/auth/require';
import { assertNoCardData } from '@/lib/payments/card-data';
import { getProviderSettings, saveProviderSettings } from '@/lib/payments/service';
import { HOTEL_PAYMENT_PROVIDERS } from '@/lib/payments/types';
import { serialize } from '@/lib/serialize';
import { Staff } from '../decorators/staff-session.decorator';
import { HotelStaffGuard } from '../guards/staff.guard';
import { withHotelTenant } from '../tenant';

const saveSchema = z
  .object({
    provider: z.enum(HOTEL_PAYMENT_PROVIDERS),
    enabled: z.boolean(),
    credentials: z.string().max(4000).optional(),
  })
  .strict();

@Controller()
@UseGuards(HotelStaffGuard)
export class AdminPaymentsController {
  @Get('api/admin/payments/provider')
  @HttpCode(200)
  getProvider(@Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.SCREEN_SETTINGS);
      return serialize(await getProviderSettings());
    });
  }

  @Put('api/admin/payments/provider')
  @HttpCode(200)
  putProvider(@Body() body: unknown, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.SCREEN_SETTINGS);
      assertNoCardData(body);
      const parsed = saveSchema.parse(body);
      return serialize(await saveProviderSettings(parsed, { userId: session.sub }));
    });
  }
}
