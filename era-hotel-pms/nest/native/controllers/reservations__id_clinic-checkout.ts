import { Controller, Get, HttpCode, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { getReservation } from '@/lib/services/reservation.service';
import { requestOrganizationId } from '@/lib/request-organization';
import { getSecret } from "@era/satellite-kit/secrets";

/** Sanatorium checkout list. A non-medical rate returns medical:false and does not call the clinic. */


@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdClinicCheckoutController {
  @Get("api/reservations/:id/clinic-checkout")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_CHECKOUT);
    const { id } = httpReq.params;
    const reservation = await getReservation(id);
    const { usesMedicalPackageCompose } = await import(
      '@/lib/services/medical-package-resolve.service'
    );
    if (!usesMedicalPackageCompose(reservation.ratePlan)) return { medical: false };

    const base = (
      process.env.CLINIC_URL ??
      process.env.ERA_CLINIC_URL ??
      ''
    ).replace(/\/$/, '');
    const token = getSecret("SATELLITE_EVENT_SERVICE_TOKEN").trim();
    if (!base || !token) return { medical: true, unavailable: true, paid: [], packageSessions: [], blocksCheckout: false };

    const qs = new URLSearchParams({
      organizationId: requestOrganizationId(),
      reservationId: id,
    });
    const res = await fetch(`${base}/api/internal/v1/stay-procedures?${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      return { medical: true, unavailable: true, paid: [], packageSessions: [], blocksCheckout: false };
    }
    const body = (await res.json()) as { data?: Record<string, unknown> };
    const data = body.data ?? body;
    return { medical: true, unavailable: false, ...data };
  
    });
    }
}
