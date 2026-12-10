import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { quoteReservationStay, resolveQuoteRoomTypeId } from '@/lib/services/pricing-quote.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const schema = z.object({
  ratePlanId: z.string().uuid(),
  checkInDate: z.coerce.date(),
  checkOutDate: z.coerce.date(),
  agencyId: z.string().uuid().optional(),
  roomTypeId: z.string().uuid().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class BookingsQuoteController {
  @Get("api/bookings/quote")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.RESERVATIONS_READ);
    const params = requestUrl.searchParams;
    const body = schema.parse({
      ratePlanId: params.get('ratePlanId'),
      checkInDate: params.get('checkInDate'),
      checkOutDate: params.get('checkOutDate'),
      agencyId: params.get('agencyId') ?? undefined,
      roomTypeId: params.get('roomTypeId') ?? undefined,
    });
    const roomTypeId = await resolveQuoteRoomTypeId(body.ratePlanId, body.roomTypeId);
    return serialize(
        await quoteReservationStay({
          ...body,
          roomTypeId,
        }),
      );
    });
  }
}
