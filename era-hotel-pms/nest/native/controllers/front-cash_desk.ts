import { Controller, HttpException, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { hotelDateKey } from '@/lib/hotel-calendar';
import { getCurrentBusinessDate } from '@/lib/services/business-date.service';
import { closeCashDeskRow, listCashDesk } from '@/lib/services/cash-desk.service';
const closeSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  payingDepartment: z.string().min(1),
  tender: z.string().min(1),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class FrontCashDeskController {
  @Get("api/front-cash/desk")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.FOLIO_READ);
    const date =
      requestUrl.searchParams.get('date') || hotelDateKey(await getCurrentBusinessDate());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new HttpException({ error: 'Invalid date' }, 400);
    }
    return serialize(await listCashDesk(date));
    });
  }

  @Post("api/front-cash/desk")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.CASH_SHIFT);
    const body = closeSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    await closeCashDeskRow({
      businessDate: body.date,
      payingDepartment: body.payingDepartment,
      tender: body.tender,
    });
    return serialize(await listCashDesk(body.date));
    });
  }
}
