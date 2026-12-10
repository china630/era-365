import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { carryDepositRemainder, payoutDepositRemainder } from '@/lib/services/folio-deposit.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { nestHeader } from "../../bridge";

const bodySchema = z.object({
  depositId: z.string().uuid(),
  action: z.enum(['payout', 'carry']),
  paymentMethod: z.enum(['CASH', 'CARD']).optional(),
  bankTerminalId: z.string().min(1).max(64).optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdDepositsSettleController {
  @Post("api/reservations/:id/deposits/settle")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
    const body = bodySchema.parse(httpReq.body);
    const audit = { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } };
    if (body.action === 'carry') {
      return serialize(await carryDepositRemainder(body.depositId, audit));
    }
    if (!body.paymentMethod) {
      throw new Error('Payout needs cash or card');
    }
    return serialize(
      await payoutDepositRemainder(
        body.depositId,
        body.paymentMethod,
        body.bankTerminalId,
        audit,
      ),
    );
  
    });
    }
}
