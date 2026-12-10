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
import { transferDeposit } from '@/lib/services/folio-deposit.service';
const bodySchema = z.object({
  depositId: z.string().uuid(),
  targetReservationId: z.string().uuid(),
  targetReservationGuestId: z.string().uuid(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class FoliosDepositsTransferController {
  @Post("api/folios/deposits/transfer")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
    const data = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const row = await transferDeposit({
      ...data,
      audit: { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
    });
    return serialize(row);
    });
  }
}
