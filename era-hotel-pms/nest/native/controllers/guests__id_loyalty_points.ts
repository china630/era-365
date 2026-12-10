import { Controller, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { createGuestLoyaltyPoint, listGuestLoyaltyPoints } from '@/lib/services/guest-loyalty-points.service';

const postSchema = z.object({
  entryDate: z.string(),
  points: z.number(),
  description: z.string().nullable().optional(),
  balanceAfter: z.number().nullable().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class GuestsIdLoyaltyPointsController {
  @Get("api/guests/:id/loyalty/points")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.GUESTS_READ);
    const { id } = httpReq.params;
    return serialize(await listGuestLoyaltyPoints(id));
  
    });
    }

  @Post("api/guests/:id/loyalty/points")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.GUESTS_WRITE);
    const { id } = httpReq.params;
    const body = postSchema.parse(httpReq.body);
    return serialize(await createGuestLoyaltyPoint(id, body));
  
    });
    }
}
