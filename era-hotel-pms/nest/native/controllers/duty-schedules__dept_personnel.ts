import { Controller, HttpException, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { assertPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { DutyScheduleError, listPersonnel, parseDeptParam } from "@/lib/duty-schedules/duty-schedule.service";
type Ctx = { params: Promise<{ dept: string }> };

@Controller()
@UseGuards(HotelStaffGuard)
export class DutySchedulesDeptPersonnelController {
  @Get("api/duty-schedules/:dept/personnel")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  try {
    assertPermission(session, PERMISSIONS.DUTY_SCHEDULES_MANAGE);
    const { dept: raw } = httpReq.params;
    const units = requestUrl.searchParams.getAll("orgUnitId").filter(Boolean);
    return await listPersonnel(parseDeptParam(raw), units.length ? units : undefined);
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
