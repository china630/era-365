import { Controller, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader } from "../../bridge";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { createRoomChangePlan, listRoomChangePlans } from '@/lib/services/reports.service';
import { requestRoomMove } from '@/lib/services/room-move-request.service';
import { hotelDateKey } from '@/lib/hotel-calendar';
const createSchema = z.object({
  reservationId: z.string().uuid(),
  fromRoomId: z.string().uuid().optional(),
  toRoomId: z.string().uuid().optional(),
  effectiveAt: z.coerce.date(),
  notes: z.string().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class ReportsRoomChangesController {
  @Get("api/reports/room-changes")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.REPORTS_READ);
    return serialize(await listRoomChangePlans());
    });
  }

  @Post("api/reports/room-changes")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.RESERVATIONS_WRITE);
    const body = createSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    if (body.toRoomId) {
      return await requestRoomMove(body.reservationId, body.toRoomId, {
          effectiveDate: hotelDateKey(body.effectiveAt),
          actorUserId: session?.sub,
          request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
        });
    }
    return serialize(await createRoomChangePlan({ ...body, createdByUserId: session?.sub }));
    });
  }
}
