import { Controller, HttpException, HttpCode, Get, Put, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { getHkHotelPolicy, saveHkHotelPolicy } from '@/lib/services/hk-nafta.service';
const schema = z.object({
  linenEveryNights: z.number().int().min(1).max(30),
  deepEveryNights: z.number().int().min(1).max(30),
  laundryExpressEnabled: z.boolean().optional(),
  laundryIntakeMode: z.enum(['ANY', 'WINDOW']).optional(),
  laundryIntakeStartHour: z.number().int().min(0).max(23).nullable().optional(),
  laundryIntakeEndHour: z.number().int().min(0).max(23).nullable().optional(),
  laundryClosedDays: z
    .enum(['ALL', 'EXCEPT_SUNDAY', 'EXCEPT_CALENDAR', 'EXCEPT_SUNDAY_AND_CALENDAR'])
    .optional(),
  laundryDueMode: z.enum(['NONE', 'BY_HOUR']).optional(),
  laundryDueCutoffHour: z.number().int().min(0).max(23).nullable().optional(),
  laundryDueAtHour: z.number().int().min(0).max(23).nullable().optional(),
  egPressureFrom: z.string().nullable().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class HousekeepingPolicyController {
  @Get("api/housekeeping/policy")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    return serialize(await getHkHotelPolicy());
    });
  }

  @Put("api/housekeeping/policy")
  @HttpCode(200)
  put_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    if (body.laundryIntakeMode === 'WINDOW') {
      if (body.laundryIntakeStartHour == null || body.laundryIntakeEndHour == null) {
        throw new HttpException({ error: 'Intake window requires start and end hour' }, 400);
      }
      if (body.laundryIntakeStartHour >= body.laundryIntakeEndHour) {
        throw new HttpException({ error: 'Intake start must be before end' }, 400);
      }
    }
    return serialize(
        await saveHkHotelPolicy(body.linenEveryNights, body.deepEveryNights, {
          laundryExpressEnabled: body.laundryExpressEnabled,
          laundryIntakeMode: body.laundryIntakeMode,
          laundryIntakeStartHour: body.laundryIntakeStartHour,
          laundryIntakeEndHour: body.laundryIntakeEndHour,
          laundryClosedDays: body.laundryClosedDays,
          laundryDueMode: body.laundryDueMode,
          laundryDueCutoffHour: body.laundryDueCutoffHour,
          laundryDueAtHour: body.laundryDueAtHour,
          egPressureFrom: body.egPressureFrom,
        }),
      );
    });
  }
}
