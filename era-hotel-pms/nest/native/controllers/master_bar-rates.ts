import { Controller, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { listBarRates, bulkUpsertBarRates } from '@/lib/services/bar-rates.service';
import { assertMasterDataRead, assertMasterDataWrite } from '@/lib/auth/master-data-guard';
import { PERMISSIONS } from '@/lib/auth/permissions';
const bulkSchema = z.object({
  ratePlanId: z.string().uuid(),
  roomTypeId: z.string().uuid(),
  from: z.coerce.date(),
  to: z.coerce.date(),
  amount: z.number().positive(),
  currencyCode: z.string().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class MasterBarRatesController {
  @Get("api/master/bar-rates")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertMasterDataRead(session, PERMISSIONS.RATES_ADMIN);
    const params = requestUrl.searchParams;
    const from = params.get('from');
    const to = params.get('to');
    return serialize(
        await listBarRates({
          ratePlanId: params.get('ratePlanId') ?? undefined,
          roomTypeId: params.get('roomTypeId') ?? undefined,
          from: from ? new Date(from) : undefined,
          to: to ? new Date(to) : undefined,
        }),
      );
    });
  }

  @Post("api/master/bar-rates")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertMasterDataWrite(session, PERMISSIONS.RATES_ADMIN);
    const body = bulkSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return serialize(await bulkUpsertBarRates(body));
    });
  }
}
