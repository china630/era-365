import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { voidPendingCharge } from '@/lib/services/settlement-hub.service';
const schema = z.object({
  reason: z.string().min(3),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class SettlementPendingIdVoidController {
  @Post("api/settlement/pending/:id/void")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.FOLIO_VOID);
    const { id } = httpReq.params;
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const voided = await voidPendingCharge(id, body.reason);
    return serialize(voided);
    });
  }
}
