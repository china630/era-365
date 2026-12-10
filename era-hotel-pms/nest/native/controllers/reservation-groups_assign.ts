import { Controller, HttpCode, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { assignReservationToGroup } from '@/lib/services/reservation-group.service';
const schema = z.object({
  reservationId: z.string().uuid(),
  groupId: z.string().uuid().nullable(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationGroupsAssignController {
  @Patch("api/reservation-groups/assign")
  @HttpCode(200)
  patch_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.RESERVATIONS_WRITE);
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const updated = await assignReservationToGroup(body.reservationId, body.groupId);
    return serialize(updated);
    });
  }
}
