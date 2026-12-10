import { Controller, HttpCode, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader } from "../../bridge";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { applyFrontOfficeRoomStatus } from '@/lib/services/room.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const schema = z.object({
  status: z
    .enum([
      'AVAILABLE',
      'OCCUPIED',
      'DIRTY',
      'CLEAN',
      'INSPECTED',
      'OOO',
      'OOS',
      'MAINTENANCE',
      'PICKUP',
    ])
    .optional(),
  hkCondition: z.enum(['DIRTY', 'PICKUP', 'CLEAN', 'INSPECTED']).optional(),
  inventoryStatus: z.enum(['IN_SERVICE', 'OOS', 'OOO']).optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class RoomsIdStatusController {
  @Patch("api/rooms/:id/status")
  @HttpCode(200)
  patch_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.ROOMS_STATUS);
    const { id } = httpReq.params;
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const room = await applyFrontOfficeRoomStatus(id, body, { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } });
    return serialize(room);
    });
  }
}
