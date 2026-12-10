import { Controller, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader } from "../../bridge";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { completeTask, listTasks } from '@/lib/services/housekeeping.service';
import { setRoomOOO, setRoomOOS } from '@/lib/services/room.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const completeSchema = z.object({ taskId: z.string().uuid() });
const oooSchema = z.object({ roomId: z.string().uuid(), days: z.number().int().positive(), notes: z.string().optional() });

@Controller()
@UseGuards(HotelStaffGuard)
export class HousekeepingTasksController {
  @Get("api/housekeeping/tasks")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    return serialize(await listTasks());
    });
  }

  @Post("api/housekeeping/tasks")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const body = (httpReq.body == null || httpReq.body === "" ? {} : httpReq.body);
    if (body.roomId && body.days) {
      const data = oooSchema.parse(body);
      if (body.kind === 'OOS') {
        return serialize(await setRoomOOS(data.roomId, data.days, data.notes, { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } }));
      }
      return serialize(await setRoomOOO(data.roomId, data.days, data.notes, { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } }));
    }
    const data = completeSchema.parse(body);
    return serialize(await completeTask(data.taskId, 'CLEAN', { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } }));
    });
  }
}
