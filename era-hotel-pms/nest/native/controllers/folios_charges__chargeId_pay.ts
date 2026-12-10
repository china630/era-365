import { Controller, HttpException, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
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
import { requireHotelModule } from '@/lib/hotel-module-gate';
import { payFolioCharge } from '@/lib/services/tour.service';
const bodySchema = z.object({
  paymentMethod: z.string().min(1).max(64),
  bankTerminalId: z.string().min(1).max(64).optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class FoliosChargesChargeIdPayController {
  @Post("api/folios/charges/:chargeId/pay")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
    await requireHotelModule('hotel_core', session.organizationId);
    const { chargeId } = httpReq.params;
    const body = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    if (body.paymentMethod === 'DEPOSIT') {
      throw new HttpException({ error: 'DEPOSIT_INTAKE_CLOSED' }, 400);
    }
    const auditRequest = { headers: { get: (name: string) => nestHeader(httpReq, name) } };
    const cashier = session.email?.trim() || session.login?.trim();
    if (cashier) {
      const { ensureOpenCashShift } = await import('@/lib/services/cash-shift.service');
      await ensureOpenCashShift({ cashier });
    }
    return serialize(
        await payFolioCharge(chargeId, body.paymentMethod, body.bankTerminalId, session.sub, auditRequest as never),
      );
    });
  }
}
