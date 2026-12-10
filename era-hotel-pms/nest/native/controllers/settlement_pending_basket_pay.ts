import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { pendingBasketPayBodySchema } from '@/lib/settlement-pending-pay.schema';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { payPendingBasket } from '@/lib/services/settlement-hub.service';


@Controller()
@UseGuards(HotelStaffGuard)
export class SettlementPendingBasketPayController {
  @Post("api/settlement/pending/basket/pay")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
    const body = pendingBasketPayBodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const paid = await payPendingBasket({
      basketRef: body.basketRef,
      paymentMethod: body.paymentMethod,
      tenders: body.tenders,
    });
    return paid;
    });
  }
}
