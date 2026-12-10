import { Controller, HttpException, HttpCode, Delete, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { localizedNameFields } from '@/lib/catalog-label';
import { serialize } from '@/lib/serialize';
import { deleteRatePlan, updateRatePlan } from '@/lib/services/master-data.service';
import { assertMasterDataWrite } from '@/lib/auth/master-data-guard';
import { PERMISSIONS } from '@/lib/auth/permissions';
const schema = z.object({
  name: z.string().min(1).optional(),
  ...localizedNameFields,
  pricePerNight: z.number().positive().optional(),
  medicalFlag: z.boolean().optional(),
  roomTypeId: z.string().uuid().nullable().optional(),
  mealPlanId: z.string().uuid().nullable().optional(),
  active: z.boolean().optional(),
  baseOccupancy: z.number().int().min(1).max(10).optional(),
  extraAdultAmount: z.number().min(0).nullable().optional(),
  thirdAdultAmount: z.number().min(0).nullable().optional(),
  extraBedAmount: z.number().min(0).nullable().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class MasterRatePlansIdController {
  @Patch("api/master/rate-plans/:id")
  @HttpCode(200)
  patch_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertMasterDataWrite(session, PERMISSIONS.RATES_ADMIN);
    const { id } = httpReq.params;
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return serialize(await updateRatePlan(id, body));
    });
  }

  @Delete("api/master/rate-plans/:id")
  @HttpCode(200)
  delete_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  try {
    assertMasterDataWrite(session, PERMISSIONS.RATES_ADMIN);
    const { id } = httpReq.params;
    await deleteRatePlan(id);
    return { ok: true };
  } catch (err) {
    const inUse = err as {
      code?: string;
      reservations?: number;
      contracts?: number;
      slices?: number;
      derived?: number;
      message?: string;
    };
    if (inUse?.code === 'RATE_PLAN_IN_USE') {
      throw new HttpException({
          error: inUse.message,
          code: 'RATE_PLAN_IN_USE',
          reservations: inUse.reservations ?? 0,
          contracts: inUse.contracts ?? 0,
          slices: inUse.slices ?? 0,
          derived: inUse.derived ?? 0,
        }, 409);
    }
    throw err;
  }
    });
  }
}
