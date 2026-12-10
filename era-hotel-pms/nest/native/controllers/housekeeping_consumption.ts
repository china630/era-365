import { Controller, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { listHkConsumption, saveHkConsumption } from '@/lib/services/hk-consumption.service';
const bodySchema = z.object({
  sku: z.string().min(1),
  qty: z.number().finite().refine((qty) => qty !== 0),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class HousekeepingConsumptionController {
  @Get("api/housekeeping/consumption")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    return serialize(await listHkConsumption());
    });
  }

  @Post("api/housekeeping/consumption")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const body = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const saved = await saveHkConsumption(body);
    return serialize(saved);
    });
  }
}
