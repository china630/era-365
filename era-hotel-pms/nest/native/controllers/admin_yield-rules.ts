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
import { listYieldRules, createYieldRule } from '@/lib/services/yield-pricing.service';

const createSchema = z.object({
  propertyCode: z.string().min(1).default('DEFAULT'),
  minOccupancyPct: z.number().min(0).max(100),
  rateAdjustment: z.number(),
  active: z.boolean().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminYieldRulesController {
  @Get("api/admin/yield-rules")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.YIELD_ADMIN);
    const rules = await listYieldRules();
    return serialize(rules);
  
    });
    }

  @Post("api/admin/yield-rules")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.YIELD_ADMIN);
    const body = createSchema.parse(httpReq.body);
    const rule = await createYieldRule({
      propertyCode: body.propertyCode,
      minOccupancyPct: body.minOccupancyPct,
      rateAdjustment: body.rateAdjustment,
      active: body.active ?? true,
    });
    return serialize(rule);
  
    });
    }
}
