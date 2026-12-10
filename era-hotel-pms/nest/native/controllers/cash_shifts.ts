import { Controller, HttpException, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader } from "../../bridge";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { closeOpenCashShift, listRecentCashShifts, openCashShiftExplicit } from '@/lib/services/cash-shift.service';
const openSchema = z.object({
  cashier: z.string().min(1),
  registerId: z.string().min(1),
  isPrimary: z.boolean().optional(),
  fiscalDeviceId: z.string().min(1).max(64).optional(),
  bankTerminalId: z.string().min(1).max(64).optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class CashShiftsController {
  @Get("api/cash/shifts")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.CASH_SHIFT);
    return serialize(await listRecentCashShifts());
    });
  }

  @Post("api/cash/shifts")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.CASH_SHIFT);
    const url = requestUrl;
    const action = url.searchParams.get('action');
    if (action === 'close') {
      const closed = await closeOpenCashShift({
        userId: session?.sub,
        request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
      });
      return serialize(closed);
    }
    const body = openSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const shift = await openCashShiftExplicit({
      ...body,
      audit: { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
    });
    throw new HttpException(serialize(shift), 201);
    });
  }
}
