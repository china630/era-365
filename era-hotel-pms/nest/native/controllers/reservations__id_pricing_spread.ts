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
import { applyStayPercent, spreadManualNightly, spreadStayTotal } from '@/lib/services/reservation-pricing.service';

const schema = z.object({
  kind: z.enum(['NIGHTLY', 'STAY_TOTAL', 'PERCENT']),
  value: z.number(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdPricingSpreadController {
  @Post("api/reservations/:id/pricing/spread")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_WRITE);
    const { id } = httpReq.params;
    const body = schema.parse(httpReq.body);
    if (body.kind === 'NIGHTLY') {
      return serialize(await spreadManualNightly(id, body.value));
    }
    if (body.kind === 'STAY_TOTAL') {
      return serialize(await spreadStayTotal(id, body.value));
    }
    return serialize(await applyStayPercent(id, body.value));
  
    });
    }
}
