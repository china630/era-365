import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader } from "../../bridge";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { PAYMENT_CATEGORIES } from '@/lib/payment-category';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const schema = z.object({
  reservationId: z.string().uuid(),
  paymentCategory: z.enum(PAYMENT_CATEGORIES),
  amount: z.number().positive(),
  reason: z.string().trim().min(1).max(500),
  paymentMethod: z.enum(['CASH', 'CARD']).optional(),
  bankTerminalId: z.string().min(1).max(64).optional(),
  folioType: z.enum(['GUEST', 'AGENCY', 'COMPANY']).optional(),
  reservationGuestId: z.string().uuid().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class FoliosCategoryRefundController {
  @Post("api/folios/category-refund")
  @HttpCode(201)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const { refundStayCategoryCredit } = await import('@/lib/services/booking-folio.service');
    const rows = await refundStayCategoryCredit({
      reservationId: body.reservationId,
      paymentCategory: body.paymentCategory,
      amount: body.amount,
      reason: body.reason,
      paymentMethod: body.paymentMethod,
      bankTerminalId: body.bankTerminalId,
      folioType: body.folioType,
      reservationGuestId: body.reservationGuestId,
      createdByUserId: session?.sub,
      auditRequest: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
    });
    return serialize(rows);
    });
  }
}
