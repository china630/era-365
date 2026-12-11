import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader } from "../../bridge";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { payGuestDebt } from '@/lib/services/folio.service';
const schema = z.object({
  amount: z.number().positive(),
  paymentMethod: z.enum(['CASH', 'CARD', 'BANK_TRANSFER']),
  bankTerminalId: z.string().uuid().optional().nullable(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class FrontCashGuestDebtIdPayController {
  @Post("api/front-cash/guest-debt/:id/pay")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
    const { id } = httpReq.params;
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return serialize(
        await payGuestDebt({
          entryId: id,
          amount: body.amount,
          paymentMethod: body.paymentMethod,
          bankTerminalId: body.bankTerminalId,
          createdByUserId: session?.sub,
          auditRequest: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
        }),
      );
    });
  }
}
