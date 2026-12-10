import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { addQuickCharge, getReservation } from '@/lib/services/reservation.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { nestHeader } from "../../bridge";

const schema = z.object({
  revenueCodeId: z.string().uuid(),
  amount: z.number().positive(),
  qty: z.number().int().positive().optional(),
  description: z.string().min(1),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdExtrasController {
  @Post("api/reservations/:id/extras")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.FOLIO_CHARGE);
    const { id } = httpReq.params;
    const body = schema.parse(httpReq.body);
    const charge = await addQuickCharge(id, {
      ...body,
      audit: { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
    });
    const reservation = await getReservation(id);
    return serialize({ charge, reservation });
  
    });
    }
}
