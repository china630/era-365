import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { checkInReservation } from '@/lib/services/reservation.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { nestHeader } from "../../bridge";

const bodySchema = z
  .object({ early: z.boolean().optional(), checkInTime: z.string().optional() })
  .optional();


@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdCheckInController {
  @Post("api/reservations/:id/check-in")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_CHECKIN);
    const { id } = httpReq.params;
    const raw = (httpReq.body == null || httpReq.body === '' ? {} : httpReq.body);
    const body = bodySchema.parse(raw ?? {});
    const reservation = await checkInReservation(id, {
      early: body?.early === true,
      checkInTime: body?.checkInTime,
      audit: { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
    });
    let guestQrToken: string | null = null;
    const { usesMedicalPackageCompose } = await import(
      '@/lib/services/medical-package-resolve.service'
    );
    if (
      usesMedicalPackageCompose(reservation.ratePlan) &&
      reservation.guest?.globalPersonId
    ) {
      try {
        const { issueGuestQrToken } = await import('@era/satellite-kit');
        const qr = await issueGuestQrToken(reservation.guest.globalPersonId);
        guestQrToken = qr?.token ?? null;
      } catch {
        guestQrToken = null;
      }
    }
    return { ...serialize(reservation), guestQrToken };
  
    });
    }
}
