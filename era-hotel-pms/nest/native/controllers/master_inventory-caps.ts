import { Controller, HttpCode, Get, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { getInventoryCaps, updateHouseOverbook } from '@/lib/services/master-data.service';
import { assertMasterDataRead, assertMasterDataWrite } from '@/lib/auth/master-data-guard';
import { PERMISSIONS } from '@/lib/auth/permissions';
const schema = z.object({
  houseOverbookAllowance: z.number().int().nonnegative(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class MasterInventoryCapsController {
  @Get("api/master/inventory-caps")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertMasterDataRead(session, PERMISSIONS.ROOMS_ADMIN);
    return serialize(await getInventoryCaps());
    });
  }

  @Patch("api/master/inventory-caps")
  @HttpCode(200)
  patch_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertMasterDataWrite(session, PERMISSIONS.ROOMS_ADMIN);
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    await updateHouseOverbook(body.houseOverbookAllowance, { userId: session?.sub });
    return serialize(await getInventoryCaps());
    });
  }
}
