import { Controller, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertMasterDataRead, assertMasterDataWrite } from '@/lib/auth/master-data-guard';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { addRatePlanSellVersion, listRatePlanSellVersions } from '@/lib/services/rate-plan-sell-versions.service';

const postSchema = z.object({
  sellPrice: z.number().positive(),
  costFloor: z.number().min(0).nullable().optional(),
  occupancy: z.number().int().min(1).max(10).optional(),
  roomTypeId: z.string().uuid(),
  mealPlanId: z.string().uuid(),
  effectiveFrom: z.string().min(8),
  seasonId: z.string().uuid().nullable().optional(),
  note: z.string().max(500).nullable().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminRatePlansIdSellVersionsController {
  @Get("api/admin/rate-plans/:id/sell-versions")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertMasterDataRead(session, PERMISSIONS.RATES_ADMIN);
    const { id } = httpReq.params;
    return serialize(await listRatePlanSellVersions(id));
  
    });
    }

  @Post("api/admin/rate-plans/:id/sell-versions")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertMasterDataWrite(session, PERMISSIONS.RATES_ADMIN);
    const { id } = httpReq.params;
    const body = postSchema.parse(httpReq.body);
    const row = await addRatePlanSellVersion({
      ratePlanId: id,
      sellPrice: body.sellPrice,
      costFloor: body.costFloor,
      occupancy: body.occupancy,
      roomTypeId: body.roomTypeId,
      mealPlanId: body.mealPlanId,
      effectiveFrom: new Date(body.effectiveFrom),
      seasonId: body.seasonId,
      note: body.note,
      createdById: session?.sub,
    });
    return serialize(row);
  
    });
    }
}
