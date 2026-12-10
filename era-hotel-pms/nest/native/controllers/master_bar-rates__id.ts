import { Controller, HttpCode, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { patchBarRate } from '@/lib/services/bar-rates.service';
import { assertMasterDataWrite } from '@/lib/auth/master-data-guard';
import { PERMISSIONS } from '@/lib/auth/permissions';
const schema = z.object({ amount: z.number().positive() });

@Controller()
@UseGuards(HotelStaffGuard)
export class MasterBarRatesIdController {
  @Patch("api/master/bar-rates/:id")
  @HttpCode(200)
  patch_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertMasterDataWrite(session, PERMISSIONS.RATES_ADMIN);
    const { id } = httpReq.params;
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return serialize(await patchBarRate(id, body.amount));
    });
  }
}
