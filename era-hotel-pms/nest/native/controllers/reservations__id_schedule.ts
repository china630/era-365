import { Controller, HttpCode, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { updateReservationSchedule } from '@/lib/services/reservation.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { resolveRestrictionOverride } from '@/lib/auth/restriction-override';
import { nestHeader } from "../../bridge";

const schema = z.object({
  checkInDate: z.coerce.date().optional(),
  checkOutDate: z.coerce.date().optional(),
  roomId: z.string().uuid().nullable().optional(),
  restrictionOverride: z.boolean().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdScheduleController {
  @Patch("api/reservations/:id/schedule")
  @HttpCode(200)
  patch_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_WRITE);
    const { id } = httpReq.params;
    const body = schema.parse(httpReq.body);
    const { loadReservationAuditSnapshot, recordReservationDiff } = await import(
      '@/lib/reservation-audit'
    );
    const before = await loadReservationAuditSnapshot(id);
    const reservation = await updateReservationSchedule(id, {
      ...body,
      restrictionOverride: resolveRestrictionOverride(session, body.restrictionOverride),
    });
    const after = await loadReservationAuditSnapshot(id);
    await recordReservationDiff(id, 'UPDATE', before, after, {
      userId: session?.sub,
      request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
    });
    return serialize(reservation);
  
    });
    }
}
