import { Controller, Delete, HttpCode, HttpException, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { findYieldRuleById, updateYieldRule, deleteYieldRule } from '@/lib/services/yield-pricing.service';

const updateSchema = z.object({
  propertyCode: z.string().min(1).optional(),
  minOccupancyPct: z.number().min(0).max(100).optional(),
  rateAdjustment: z.number().optional(),
  active: z.boolean().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminYieldRulesIdController {
  @Patch("api/admin/yield-rules/:id")
  @HttpCode(200)
  patch_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.YIELD_ADMIN);
    const { id } = httpReq.params;
    const body = updateSchema.parse(httpReq.body);
    const existing = await findYieldRuleById(id);
    if (!existing) throw new HttpException({ error: 'Yield rule not found' }, 404);
    const rule = await updateYieldRule(id, body);
    return serialize(rule);
  
    });
    }

  @Delete("api/admin/yield-rules/:id")
  @HttpCode(200)
  delete_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.YIELD_ADMIN);
    const { id } = httpReq.params;
    const existing = await findYieldRuleById(id);
    if (!existing) throw new HttpException({ error: 'Yield rule not found' }, 404);
    await deleteYieldRule(id);
    return { deleted: true };
  
    });
    }
}
