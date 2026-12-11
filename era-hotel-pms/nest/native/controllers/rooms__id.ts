import { Controller, HttpCode, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { roomContentFields } from '@/lib/hotel-amenities';
import { serialize } from '@/lib/serialize';
import { updateRoomMasterData } from '@/lib/services/room.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const patchSchema = z.object({
  roomTypeId: z.string().uuid().optional(),
  floor: z.number().int().optional(),
  description: z.string().optional().nullable(),
  viewCode: z.string().optional().nullable(),
  bedTypeCode: z.string().optional().nullable(),
  location: z.string().optional().nullable(),
  maxBed: z.number().int().optional().nullable(),
  disabled: z.boolean().optional(),
  deleted: z.boolean().optional(),
  ...roomContentFields,
});

@Controller()
@UseGuards(HotelStaffGuard)
export class RoomsIdController {
  @Patch("api/rooms/:id")
  @HttpCode(200)
  patch_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.ROOMS_ADMIN);
    const { id } = httpReq.params;
    const body = patchSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    if (Object.keys(body).length === 0) {
      throw new Error('No fields to update');
    }
    const room = await updateRoomMasterData(id, body);
    return serialize(room);
    });
  }
}
