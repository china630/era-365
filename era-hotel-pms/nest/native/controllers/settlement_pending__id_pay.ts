import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { pendingPayBodySchema } from '@/lib/settlement-pending-pay.schema';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { payPendingCharge } from '@/lib/services/settlement-hub.service';


@Controller()
@UseGuards(HotelStaffGuard)
export class SettlementPendingIdPayController {
  @Post("api/settlement/pending/:id/pay")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
    const { id } = httpReq.params;
    const body = pendingPayBodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const paid = await payPendingCharge({
      pendingId: id,
      paymentMethod: body.paymentMethod,
      amount: body.amount,
      tenders: body.tenders,
    });
    return serialize(paid);
    });
  }
}
