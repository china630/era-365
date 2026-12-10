import { Controller, HttpCode, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { finishAppointment, markNoShow } from '@/lib/services/procedure-schedule.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const finishSchema = z.object({
  action: z.enum(['finish', 'no_show']),
  auditNote: z.string().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class ProceduresAppointmentsIdController {
  @Patch("api/procedures/appointments/:id")
  @HttpCode(200)
  patch_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.MEDICAL_MANAGE);
    const { id } = httpReq.params;
    const body = finishSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));

    const result =
      body.action === 'finish'
        ? await finishAppointment(id, body.auditNote)
        : { appointment: await markNoShow(id), includedInPackage: false, folioChargeId: null };

    return serialize(result);
    });
  }
}
