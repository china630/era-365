import { Controller, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { proposeRosterWeek, setRosterCell, reorderHousekeepers, moveHousekeeperDepartment, listHousekeepersForRoster, getRosterWeekByStart } from '@/lib/services/hk-nafta.service';
const propose = z.object({ weekStart: z.string(), action: z.literal('propose').optional() });
const cell = z.object({
  cellId: z.string().uuid(),
  kind: z.enum(['E', 'L', 'N', 'OFF', 'EG', 'CUSTOM']),
  customStart: z.string().optional(),
  customEnd: z.string().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class HousekeepingRosterController {
  @Get("api/housekeeping/roster")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const weekStart = requestUrl.searchParams.get('weekStart');
    if (!weekStart) {
      const maids = await listHousekeepersForRoster();
      return serialize(maids);
    }
    const week = await getRosterWeekByStart(weekStart);
    return serialize(week);
    });
  }

  @Post("api/housekeeping/roster")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const body = (httpReq.body == null || httpReq.body === "" ? {} : httpReq.body);
    if (Array.isArray(body.orderedIds)) {
      await reorderHousekeepers(body.orderedIds.map(String));
      return { ok: true };
    }
    if (body.housekeeperId && body.department) {
      return serialize(
          await moveHousekeeperDepartment(
            String(body.housekeeperId),
            body.department as 'ROOMS' | 'PUBLIC_AREA' | 'LAUNDRY',
          ),
        );
    }
    if (body.cellId) {
      const data = cell.parse(body);
      return serialize(await setRosterCell(data.cellId, data.kind, data.customStart, data.customEnd));
    }
    const data = propose.parse(body);
    return serialize(await proposeRosterWeek(data.weekStart));
    });
  }
}
