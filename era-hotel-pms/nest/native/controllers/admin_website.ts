import { Body, Controller, Get, HttpCode, Patch, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import type { SatelliteStaffSessionPayload } from '@era/satellite-kit';
import { z } from 'zod';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { assertPermission } from '@/lib/auth/require';
import { recordHotelAudit } from '@/lib/satellite-audit';
import { blocksSchema, heroSchema, otaSchema, restaurantSchema, themeSchema } from '@/lib/hotel-website-content';
import { readWebsiteAdmin, updateWebsiteAdmin } from '@/lib/services/hotel-website.service';
import { Staff } from '../decorators/staff-session.decorator';
import { HotelStaffGuard } from '../guards/staff.guard';
import { withHotelTenant } from '../tenant';
import { nestHeader } from '../../bridge';

const patchSchema = z
  .object({
    slug: z.string().trim().min(3).max(48).optional(),
    enabled: z.boolean().optional(),
    theme: themeSchema.optional(),
    hero: heroSchema.optional(),
    blocks: blocksSchema.optional(),
    restaurant: restaurantSchema.optional(),
    ota: otaSchema.optional(),
  })
  .strict();

@Controller()
@UseGuards(HotelStaffGuard)
export class AdminWebsiteController {
  @Get('api/admin/website')
  @HttpCode(200)
  getConfig(@Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.SCREEN_SETTINGS);
      return readWebsiteAdmin();
    });
  }

  @Patch('api/admin/website')
  @HttpCode(200)
  patchConfig(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.SCREEN_SETTINGS);
      const body = patchSchema.parse(httpReq.body ?? {});
      const saved = await updateWebsiteAdmin(body);
      await recordHotelAudit(
        {
          userId: session.sub,
          request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
        },
        'HotelWebsiteConfig',
        saved.id,
        'UPDATE',
        { slug: saved.slug, enabled: saved.enabled },
      );
      return saved;
    });
  }
}
