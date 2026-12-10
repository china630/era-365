import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertAnyPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { getOccupancyForecast } from '@/lib/services/forecast.service';
const querySchema = z.object({
  days: z.coerce
    .number()
    .int()
    .optional()
    .default(14)
    .refine((d) => [7, 14, 30, 90].includes(d), {
      message: 'days must be 7, 14, 30, or 90',
    }),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class ExecutiveForecastController {
  @Get("api/executive/forecast")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertAnyPermission(session, [
      PERMISSIONS.REPORTS_READ,
      PERMISSIONS.RESERVATIONS_READ,
    ]);
    const params = Object.fromEntries(requestUrl.searchParams);
    const { days } = querySchema.parse(params);
    return serialize(await getOccupancyForecast(days));
    });
  }
}
