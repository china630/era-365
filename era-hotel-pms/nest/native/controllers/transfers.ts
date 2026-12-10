import { Controller, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { createTransferOrder, listTransferOrders, listVehicles } from '@/lib/services/transfer.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const bodySchema = z.object({
  reservationId: z.string().uuid(),
  payerReservationId: z.string().uuid().optional(),
  direction: z.enum(['IN', 'OUT']),
  flightNo: z.string().optional(),
  pickupAt: z.string().datetime(),
  vehicleId: z.string().uuid().optional(),
  vehicleType: z.enum(['SEDAN', 'SUV', 'MINIVAN', 'MINIBUS', 'BUS', 'OTHER']).optional(),
  passengers: z
    .array(
      z.object({
        reservationId: z.string().uuid(),
        reservationGuestId: z.string().uuid().optional(),
        guestId: z.string().uuid().optional(),
        guestName: z.string().optional(),
      }),
    )
    .optional(),
  price: z.number().nonnegative(),
  notes: z.string().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class TransfersController {
  @Get("api/transfers")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.TRANSFERS_WRITE);

    const url = requestUrl;
    const reservationId = url.searchParams.get('reservationId') ?? undefined;
    const guestId = url.searchParams.get('guestId') ?? undefined;
    const status = url.searchParams.get('status') ?? undefined;
    const direction = url.searchParams.get('direction') ?? undefined;
    const hasFlight = url.searchParams.get('hasFlight');
    const fromStr = url.searchParams.get('from');
    const toStr = url.searchParams.get('to');

    const [orders, vehicles] = await Promise.all([
      listTransferOrders({
        reservationId,
        guestId,
        status,
        direction,
        hasFlight: hasFlight === '1' || hasFlight === 'true',
        from: fromStr ? new Date(fromStr) : undefined,
        to: toStr ? new Date(toStr) : undefined,
      }),
      listVehicles(),
    ]);

    return serialize({ orders, vehicles });
    });
  }

  @Post("api/transfers")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.TRANSFERS_WRITE);
    const body = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const created = await createTransferOrder({
      ...body,
      pickupAt: new Date(body.pickupAt),
    });
    return serialize(created);
    });
  }
}
