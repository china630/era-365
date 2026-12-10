import { Controller, HttpCode, HttpException, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { getFolioReservationId, moveHeldDepositsOntoFolio } from '@/lib/services/folio-deposit.service';

const bodySchema = z.object({
  folioId: z.string().uuid(),
  amount: z.number().positive(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdDepositsApplyController {
  @Post("api/reservations/:id/deposits/apply")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
    const body = bodySchema.parse(httpReq.body);
    const reservationId = await getFolioReservationId(body.folioId);
    if (!reservationId) throw new HttpException({ error: 'Folio not found' }, 404);
    const moved = await moveHeldDepositsOntoFolio(reservationId);
    if (moved <= 0) throw new HttpException({ error: 'No held deposit to apply' }, 400);
    return serialize({ applied: moved });
  
    });
    }
}
