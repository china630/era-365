import { Controller, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { listDeposits, recordDeposit } from '@/lib/services/folio-deposit.service';
import { nestHeader } from "../../bridge";

const bodySchema = z.object({
  reservationGuestId: z.string().uuid(),
  amount: z.number().positive(),
  paymentMethod: z.enum(['CASH', 'CARD']),
  bankTerminalId: z.string().min(1).max(64).optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdDepositsController {
  @Get("api/reservations/:id/deposits")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.FOLIO_READ);
    const { id } = httpReq.params;
    return serialize(await listDeposits(id));
  
    });
    }

  @Post("api/reservations/:id/deposits")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
    const { id } = httpReq.params;
    const data = bodySchema.parse(httpReq.body);
    const row = await recordDeposit({
      reservationId: id,
      reservationGuestId: data.reservationGuestId,
      amount: data.amount,
      paymentMethod: data.paymentMethod,
      bankTerminalId: data.bankTerminalId,
      audit: { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
    });
    return serialize(row);
  
    });
    }
}
