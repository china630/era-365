import { Controller, Get, HttpCode, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from "@/lib/serialize";
import { assertMasterDataRead } from "@/lib/auth/master-data-guard";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { listPriceSeasons } from "@/lib/services/price-season.service";

@Controller()
@UseGuards(HotelStaffGuard)
export class AdminPriceSeasonsController {
  @Get("api/admin/price-seasons")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertMasterDataRead(session, PERMISSIONS.SEASONS_ADMIN);
    return serialize(await listPriceSeasons());
  
    });
    }
}
