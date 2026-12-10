import { Controller, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { bakuDayBounds, todayBakuYmd } from '@era/satellite-kit/time';
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { createPosReservation, listPosReservations } from '@/lib/services/pos.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const schema = z.object({
  resourceId: z.string().uuid(),
  startAt: z.string(),
  endAt: z.string(),
  partySize: z.number().int().optional(),
  reservationId: z.string().uuid().optional(),
  guestName: z.string().optional(),
  notes: z.string().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class PosReservationsController {
  @Get("api/pos/reservations")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.POS_READ);
    const url = requestUrl;
    const dateStr = url.searchParams.get('date') ?? todayBakuYmd();
    const { start, end } = bakuDayBounds(dateStr);
    return serialize(await listPosReservations(start, end));
    });
  }

  @Post("api/pos/reservations")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.POS_WRITE);
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const row = await createPosReservation({
      resourceId: body.resourceId,
      startAt: new Date(body.startAt),
      endAt: new Date(body.endAt),
      partySize: body.partySize,
      reservationId: body.reservationId,
      guestName: body.guestName,
      notes: body.notes,
    });
    return serialize(row);
    });
  }
}
