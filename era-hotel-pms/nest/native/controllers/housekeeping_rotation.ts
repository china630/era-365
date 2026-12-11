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
import { rotatePairsForDate, ensureFloorPairs, swapRotationPairs, listHkRotationDay } from '@/lib/services/hk-nafta.service';
const schema = z.object({
  date: z.string(),
  shiftKind: z.enum(['E', 'L', 'N']).optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class HousekeepingRotationController {
  @Get("api/housekeeping/rotation")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const date = requestUrl.searchParams.get('date');
    if (!date) return serialize(await ensureFloorPairs());
    return serialize(await listHkRotationDay(date));
    });
  }

  @Post("api/housekeeping/rotation")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const body = (httpReq.body == null || httpReq.body === "" ? {} : httpReq.body);
    if (body.rowIdA && body.rowIdB) {
      return serialize(await swapRotationPairs(String(body.rowIdA), String(body.rowIdB)));
    }
    const data = schema.parse(body);
    return serialize(await rotatePairsForDate(data.date, data.shiftKind ?? 'E'));
    });
  }
}
