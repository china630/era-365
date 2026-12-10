import { Controller, Get, HttpCode, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { previewEarlyCheckoutUnusedNights } from '@/lib/services/early-checkout-unused-nights.service';




@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdEarlyCheckoutPreviewController {
  @Get("api/reservations/:id/early-checkout-preview")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_CHECKOUT);
    const { id } = httpReq.params;
    const preview = await previewEarlyCheckoutUnusedNights(id);
    return preview;
  
    });
    }
}
