import { Controller, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { z } from "zod";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { stayCheckIn, stayCheckOut } from '@/lib/hotel-calendar';
import { listNamedGuestOverlaps } from '@/lib/services/reservation.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';

const draftSchema = z
  .object({
    guestId: z.string().nullable().optional(),
    guestFullName: z.string().nullable().optional(),
    adults: z.number().int().optional(),
    checkIn: z.string().optional(),
    checkOut: z.string().optional(),
    pax: z
      .array(
        z.object({
          guestId: z.string().nullable().optional(),
          firstName: z.string().nullable().optional(),
          lastName: z.string().nullable().optional(),
        }),
      )
      .optional(),
  })
  .optional();

@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdGuestOverlapsController {
  @Get("api/reservations/:id/guest-overlaps")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_READ);
    const { id } = httpReq.params;
    return serialize(await listNamedGuestOverlaps(id));
  
    });
    }

  @Post("api/reservations/:id/guest-overlaps")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.RESERVATIONS_READ);
      const { id } = httpReq.params;
      const raw = httpReq.body == null || httpReq.body === '' ? {} : httpReq.body;
      const body = draftSchema.parse(raw ?? {});
      return serialize(
        await listNamedGuestOverlaps(String(id), {
          guestId: body?.guestId,
          guestFullName: body?.guestFullName,
          adults: body?.adults,
          checkIn: body?.checkIn ? stayCheckIn(body.checkIn) : undefined,
          checkOut: body?.checkOut ? stayCheckOut(body.checkOut) : undefined,
          pax: body?.pax,
        }),
      );
    });
  }
}
