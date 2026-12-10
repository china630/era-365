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
import { transferFolioPayment } from '@/lib/services/folio-transfer.service';
const bodySchema = z.object({
  note: z.string().trim().min(1).max(500),
  targetFolioType: z.enum(['GUEST', 'AGENCY', 'COMPANY']).optional(),
  targetReservationId: z.string().uuid().optional(),
  targetReservationGuestId: z.string().uuid().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class FoliosPaymentsIdTransferController {
  @Post("api/folios/payments/:id/transfer")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
    const { id } = httpReq.params;
    const body = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return serialize(
        await transferFolioPayment({
          paymentId: id,
          note: body.note,
          targetFolioType: body.targetFolioType,
          targetReservationId: body.targetReservationId,
          targetReservationGuestId: body.targetReservationGuestId,
          actorUserId: session?.sub,
          request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
        }),
      );
    });
  }
}
