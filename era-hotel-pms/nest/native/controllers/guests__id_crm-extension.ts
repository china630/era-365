import { Controller, Get, HttpCode, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { getGuestCrmExtension, upsertGuestCrmExtension } from '@/lib/services/guest-crm-extension.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';

const patchSchema = z.object({
  interests: z.array(z.string()).optional(),
  socialMedia: z.record(z.string()).optional(),
  generalCrmNotes: z.string().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class GuestsIdCrmExtensionController {
  @Get("api/guests/:id/crm-extension")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.GUESTS_READ);
    const { id } = httpReq.params;
    return serialize(await getGuestCrmExtension(id));
  
    });
    }

  @Patch("api/guests/:id/crm-extension")
  @HttpCode(200)
  patch_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.GUESTS_WRITE);
    const { id } = httpReq.params;
    const body = patchSchema.parse(httpReq.body);
    await upsertGuestCrmExtension(id, body);
    return serialize(await getGuestCrmExtension(id));
  
    });
    }
}
