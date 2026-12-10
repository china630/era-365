import { Controller, HttpCode, Get, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { confirmBanquetEvent, getBanquetEvent } from '@/lib/services/banquet.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const patchSchema = z.object({
  action: z.enum(['confirm']),
  preferredFolioType: z.enum(['GUEST', 'COMPANY', 'AGENCY']).optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class BanquetsIdController {
  @Get("api/banquets/:id")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.BANQUETS_READ);
    const { id } = httpReq.params;
    return serialize(await getBanquetEvent(id));
    });
  }

  @Patch("api/banquets/:id")
  @HttpCode(200)
  patch_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.BANQUETS_WRITE);
    const { id } = httpReq.params;
    const body = patchSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));

    if (body.action === 'confirm') {
      return serialize(
          await confirmBanquetEvent(id, {
            preferredFolioType: body.preferredFolioType,
          }),
        );
    }

    return serialize(await getBanquetEvent(id));
    });
  }
}
