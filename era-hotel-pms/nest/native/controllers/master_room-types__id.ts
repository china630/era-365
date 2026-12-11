import { Controller, HttpCode, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader } from "../../bridge";
import { z } from 'zod';
import { localizedNameFields } from '@/lib/catalog-label';
import { roomContentFields } from '@/lib/hotel-amenities';
import { serialize } from '@/lib/serialize';
import { updateRoomType } from '@/lib/services/master-data.service';
import { assertMasterDataWrite } from '@/lib/auth/master-data-guard';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { recordHotelAudit } from '@/lib/satellite-audit';
const schema = z.object({
  name: z.string().min(1).optional(),
  ...localizedNameFields,
  baseQuota: z.number().int().positive().optional(),
  overbookAllowance: z.number().int().nonnegative().optional(),
  adultCapacity: z.number().int().optional(),
  standardAdults: z.number().int().min(1).max(10).optional(),
  childCapacity: z.number().int().optional(),
  active: z.boolean().optional(),
  ...roomContentFields,
});

@Controller()
@UseGuards(HotelStaffGuard)
export class MasterRoomTypesIdController {
  @Patch("api/master/room-types/:id")
  @HttpCode(200)
  patch_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertMasterDataWrite(session, PERMISSIONS.ROOMS_ADMIN);
    const { id } = httpReq.params;
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const updated = await updateRoomType(id, body, { userId: session?.sub });
    if (body.active === false) {
      await recordHotelAudit(
        { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
        'RoomType',
        id,
        'RETIRE',
        { patch: body },
      );
    }
    return serialize(updated);
    });
  }
}
