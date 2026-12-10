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
import { createPromotionCode, listPromotionCodes } from '@/lib/services/wave-b-master.service';

const schema = z.object({
  code: z.string().min(1),
  discountPercent: z.number().min(0).max(100),
  validFrom: z.coerce.date(),
  validTo: z.coerce.date().optional(),
  active: z.boolean().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminPromotionCodesController {
  @Get("api/admin/promotion-codes")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.PROMO_ADMIN);
    return serialize(await listPromotionCodes());
  
    });
    }

  @Post("api/admin/promotion-codes")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.PROMO_ADMIN);
    const body = schema.parse(httpReq.body);
    return serialize(await createPromotionCode(body));
  
    });
    }
}
