import { Controller, Get, HttpCode, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { getGuestLoyalty, setGuestLoyaltyTier } from '@/lib/services/guest-aux.service';

const patchSchema = z.object({ loyaltyTier: z.string().optional() });


@Controller()
@UseGuards(HotelStaffGuard)
export class GuestsIdLoyaltyController {
  @Get("api/guests/:id/loyalty")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.GUESTS_READ);
    const { id } = httpReq.params;
    return serialize(await getGuestLoyalty(id));
  
    });
    }

  @Patch("api/guests/:id/loyalty")
  @HttpCode(200)
  patch_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.GUESTS_WRITE);
    const { id } = httpReq.params;
    const body = patchSchema.parse(httpReq.body);
    return serialize(await setGuestLoyaltyTier(id, body.loyaltyTier));
  
    });
    }
}
