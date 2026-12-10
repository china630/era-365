import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { previewStayAmendment } from '@/lib/services/stay-amendment.service';

const schema = z.object({
  effectiveDate: z.coerce.date(),
  roomTypeId: z.string().uuid(),
  ratePlanId: z.string().uuid(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdAmendmentsPreviewController {
  @Post("api/reservations/:id/amendments/preview")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_WRITE);
    const { id } = httpReq.params;
    const body = schema.parse(httpReq.body);
    return previewStayAmendment({
      reservationId: id,
      effectiveDate: body.effectiveDate,
      roomTypeId: body.roomTypeId,
      ratePlanId: body.ratePlanId,
    });
  
    });
    }
}
