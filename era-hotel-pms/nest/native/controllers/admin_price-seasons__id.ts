import { Controller, HttpCode, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from "zod";
import { serialize } from "@/lib/serialize";
import { assertMasterDataWrite } from "@/lib/auth/master-data-guard";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { updatePriceSeason } from "@/lib/services/price-season.service";

const patchSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  startsOn: z.string().min(8),
  endsOn: z.string().min(8),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminPriceSeasonsIdController {
  @Patch("api/admin/price-seasons/:id")
  @HttpCode(200)
  patch_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertMasterDataWrite(session, PERMISSIONS.SEASONS_ADMIN);
    const { id } = httpReq.params;
    const body = patchSchema.parse(httpReq.body);
    const row = await updatePriceSeason(id, body, session?.sub);
    return serialize(row);
  
    });
    }
}
