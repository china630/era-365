import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { createAppointment } from '@/lib/services/procedure-schedule.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const bodySchema = z.object({
  reservationId: z.string().uuid(),
  serviceId: z.string().uuid(),
  staffName: z.string().optional(),
  placeCode: z.string().optional(),
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class ProceduresAppointmentsController {
  @Post("api/procedures/appointments")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.MEDICAL_MANAGE);
    const body = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const created = await createAppointment({
      ...body,
      startAt: new Date(body.startAt),
      endAt: new Date(body.endAt),
    });
    return serialize(created);
    });
  }
}
