import { Controller, HttpException, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from "zod";
import { serialize } from "@/lib/serialize";
import { assertPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { DutyScheduleError, copyPreviousWeek, deleteCell, getOrCreateWeek, parseDeptParam, setWeekStatus, upsertCell } from "@/lib/duty-schedules/duty-schedule.service";
type Ctx = { params: Promise<{ dept: string }> };



const upsertSchema = z.object({
  action: z.literal("upsertCell").optional(),
  weekStart: z.string().min(8),
  workDate: z.string().min(8),
  axisId: z.string().uuid(),
  globalPersonId: z.string().min(1),
  shiftCode: z.string().min(1),
  personName: z.string().optional(),
  orgUnitId: z.string().nullable().optional(),
  orgUnitName: z.string().nullable().optional(),
  positionId: z.string().nullable().optional(),
  positionName: z.string().nullable().optional(),
});

const deleteSchema = z.object({
  action: z.literal("deleteCell"),
  cellId: z.string().uuid(),
});

const statusSchema = z.object({
  action: z.literal("setStatus"),
  weekStart: z.string().min(8),
  status: z.enum(["DRAFT", "APPROVED"]),
});

const copySchema = z.object({
  action: z.literal("copyPreviousWeek"),
  weekStart: z.string().min(8),
  replace: z.boolean().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class DutySchedulesDeptWeekController {
  @Get("api/duty-schedules/:dept/week")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  try {
    assertPermission(session, PERMISSIONS.DUTY_SCHEDULES_MANAGE);
    const { dept: raw } = httpReq.params;
    const weekStart = requestUrl.searchParams.get("weekStart");
    if (!weekStart) {
      throw new HttpException({ error: "weekStart required", code: "WEEK_START_REQUIRED" }, 400);
    }
    return serialize(await getOrCreateWeek(parseDeptParam(raw), weekStart));
  } catch (err) {
    if (err instanceof DutyScheduleError) {
      return await (async () => { const __status = (
        { status: err.status }).status ?? 200; if (__status !== 200) throw new HttpException({ error: err.message, code: err.code }, __status); return { error: err.message, code: err.code }; })();
    }
    throw err;
  }
    });
  }

  @Post("api/duty-schedules/:dept/week")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  try {
    assertPermission(session, PERMISSIONS.DUTY_SCHEDULES_MANAGE);
    const { dept: raw } = httpReq.params;
    const dept = parseDeptParam(raw);
    const body = (httpReq.body == null || httpReq.body === "" ? {} : httpReq.body);

    if (body?.action === "deleteCell") {
      const data = deleteSchema.parse(body);
      return await deleteCell(data.cellId);
    }
    if (body?.action === "setStatus") {
      const data = statusSchema.parse(body);
      return serialize(await setWeekStatus(dept, data.weekStart, data.status));
    }
    if (body?.action === "copyPreviousWeek") {
      const data = copySchema.parse(body);
      return serialize(
          await copyPreviousWeek(dept, data.weekStart, { replace: data.replace }),
        );
    }

    const data = upsertSchema.parse(body);
    return serialize(
        await upsertCell({
          dept,
          weekStart: data.weekStart,
          workDate: data.workDate,
          axisId: data.axisId,
          globalPersonId: data.globalPersonId,
          shiftCode: data.shiftCode,
          personName: data.personName,
          orgUnitId: data.orgUnitId,
          orgUnitName: data.orgUnitName,
          positionId: data.positionId,
          positionName: data.positionName,
        }),
      );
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
