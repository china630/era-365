import { Controller, Delete, HttpCode, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { deleteEmptyReservation } from '@/lib/services/delete-reservation.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { nestHeader } from "../../bridge";

const schema = z.object({
  reason: z.string().trim().min(1).max(500),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdController {
  @Delete("api/reservations/:id")
  @HttpCode(200)
  delete_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_CANCEL);
    const { id } = httpReq.params;
    const body = schema.parse((httpReq.body == null || httpReq.body === '' ? {} : httpReq.body));
    return serialize(await deleteEmptyReservation(id, body.reason, { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } }));
  
    });
    }
}
