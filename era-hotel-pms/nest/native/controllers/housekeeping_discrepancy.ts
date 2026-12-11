import { Controller, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { todayBakuYmd } from '@era/satellite-kit/time';
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { recordDiscrepancy, escalateVisitFlags, listDiscrepanciesWithRooms, clearDiscrepancyForRoom } from '@/lib/services/hk-nafta.service';
const schema = z.object({
  roomId: z.string().uuid(),
  date: z.string(),
  kind: z.enum(['SKIP', 'SLEEP']).nullable(),
  notes: z.string().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class HousekeepingDiscrepancyController {
  @Get("api/housekeeping/discrepancy")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const date = requestUrl.searchParams.get('date') ?? todayBakuYmd();
    const withRoom = await listDiscrepanciesWithRooms(date);
    const escalations = await escalateVisitFlags(date);
    return serialize({ rows: withRoom, escalations });
    });
  }

  @Post("api/housekeeping/discrepancy")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    if (!body.kind) {
      await clearDiscrepancyForRoom(body.roomId, body.date);
      return { cleared: true };
    }
    return serialize(await recordDiscrepancy(body.roomId, body.date, body.kind, body.notes));
    });
  }
}
