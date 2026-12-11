import { Controller, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { todayBakuYmd } from '@era/satellite-kit/time';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { accrueEgForDate, burnEgBalances, listHousekeeperEgBalances } from '@/lib/services/hk-nafta.service';


@Controller()
@UseGuards(HotelStaffGuard)
export class HousekeepingEgController {
  @Get("api/housekeeping/eg")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    return serialize(await listHousekeeperEgBalances());
    });
  }

  @Post("api/housekeeping/eg")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const body = ((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body)) as { date?: string; burn?: boolean };
    const date = body.date ?? todayBakuYmd();
    if (body.burn) return serialize(await burnEgBalances(date));
    return serialize(await accrueEgForDate(date));
    });
  }
}
