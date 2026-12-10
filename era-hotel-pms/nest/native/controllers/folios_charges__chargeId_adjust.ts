import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader } from "../../bridge";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { postFolioAdjustment } from '@/lib/services/folio.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const bodySchema = z.object({
  amount: z.number().refine((value) => Number.isFinite(value) && value !== 0, 'Amount must be non-zero'),
  reason: z.string().trim().min(1).max(500),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class FoliosChargesChargeIdAdjustController {
  @Post("api/folios/charges/:chargeId/adjust")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.FOLIO_CHARGE);
    const { chargeId } = httpReq.params;
    const body = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const result = await postFolioAdjustment({
      chargeId,
      amount: body.amount,
      reason: body.reason,
      audit: { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
    });
    return serialize(result);
    });
  }
}
