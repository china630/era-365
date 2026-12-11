import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { getOccupancyGrid } from '@/lib/services/occupancy.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const querySchema = z.object({
  from: z.coerce.date().optional(),
  days: z.coerce.number().int().min(1).max(90).optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class ReportsOccupancyController {
  @Get("api/reports/occupancy")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.REPORTS_READ);

    const params = Object.fromEntries(requestUrl.searchParams);
    const { from, days } = querySchema.parse(params);

    return serialize(await getOccupancyGrid({ from, days }));
    });
  }
}
