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
import { createChildPricingRow, listChildPricingMatrix } from '@/lib/services/wave-b-master.service';

const schema = z.object({
  ageFrom: z.number().int().min(0),
  ageTo: z.number().int().min(0),
  discountPercent: z.number().min(0).max(100),
  amountOverride: z.number().min(0).nullable().optional(),
  freeCount: z.number().int().min(0).optional(),
  active: z.boolean().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminChildMatrixController {
  @Get("api/admin/child-matrix")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.CHILD_MATRIX_ADMIN);
    return serialize(await listChildPricingMatrix());
  
    });
    }

  @Post("api/admin/child-matrix")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.CHILD_MATRIX_ADMIN);
    const body = schema.parse(httpReq.body);
    return serialize(await createChildPricingRow(body));
  
    });
    }
}
