import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { undoCheckout } from '@/lib/services/undo-checkout.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { nestHeader } from "../../bridge";

const schema = z.object({
  reason: z.string().trim().min(1).max(500),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdUndoCheckoutController {
  @Post("api/reservations/:id/undo-checkout")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_CHECKOUT);
    const { id } = httpReq.params;
    const body = schema.parse(httpReq.body);
    return serialize(
      await undoCheckout(id, body.reason, { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } }),
    );
  
    });
    }
}
