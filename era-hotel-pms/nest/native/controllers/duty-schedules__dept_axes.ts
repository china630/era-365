import { Controller, HttpException, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from "zod";
import { assertPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { DutyScheduleError, listAxes, parseDeptParam, upsertAxis } from "@/lib/duty-schedules/duty-schedule.service";
type Ctx = { params: Promise<{ dept: string }> };



const bodySchema = z.object({
  code: z.string().min(1).max(40),
  name: z.string().min(1).max(120),
  kind: z.string().min(1).max(40).optional(),
  sortOrder: z.number().int().optional(),
  active: z.boolean().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class DutySchedulesDeptAxesController {
  @Get("api/duty-schedules/:dept/axes")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  try {
    assertPermission(session, PERMISSIONS.DUTY_SCHEDULES_MANAGE);
    const { dept: raw } = httpReq.params;
    return await listAxes(parseDeptParam(raw));
  } catch (err) {
    if (err instanceof DutyScheduleError) {
      return await (async () => { const __status = (
        { status: err.status }).status ?? 200; if (__status !== 200) throw new HttpException({ error: err.message, code: err.code }, __status); return { error: err.message, code: err.code }; })();
    }
    throw err;
  }
    });
  }

  @Post("api/duty-schedules/:dept/axes")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  try {
    assertPermission(session, PERMISSIONS.DUTY_SCHEDULES_MANAGE);
    const { dept: raw } = httpReq.params;
    const body = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return await upsertAxis(parseDeptParam(raw), body);
  } catch (err) {
    if (err instanceof DutyScheduleError) {
      return await (async () => { const __status = (
        { status: err.status }).status ?? 200; if (__status !== 200) throw new HttpException({ error: err.message, code: err.code }, __status); return { error: err.message, code: err.code }; })();
    }
    throw err;
  }
    });
  }
}
