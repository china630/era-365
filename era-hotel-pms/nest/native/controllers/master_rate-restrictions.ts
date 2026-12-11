import { Controller, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import {
  bulkUpsertRateRestrictions,
  listRateRestrictionMatrix,
  upsertRateRestrictionCell,
} from '@/lib/services/rate-restrictions.service';
import { assertMasterDataRead, assertMasterDataWrite } from '@/lib/auth/master-data-guard';
import { PERMISSIONS } from '@/lib/auth/permissions';

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const stayLimit = z.number().int().min(1).max(365).nullable();

const fieldsSchema = z
  .object({
    price: z.number().min(0).nullable().optional(),
    minStayArrival: stayLimit.optional(),
    minStayThrough: stayLimit.optional(),
    maxStay: stayLimit.optional(),
    closedToArrival: z.boolean().optional(),
    closedToDeparture: z.boolean().optional(),
    stopSell: z.boolean().optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'At least one field is required',
  });

const cellSchema = z.object({
  roomTypeId: z.string().uuid(),
  ratePlanId: z.string().uuid(),
  date: ymd,
  fields: fieldsSchema,
});

const bulkSchema = z.object({
  from: ymd,
  to: ymd,
  weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  roomTypeIds: z.array(z.string().uuid()).min(1).max(40),
  ratePlanIds: z.array(z.string().uuid()).min(1).max(40),
  fields: fieldsSchema,
});

@Controller()
@UseGuards(HotelStaffGuard)
export class MasterRateRestrictionsController {
  @Get("api/master/rate-restrictions")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
      assertMasterDataRead(session, PERMISSIONS.RATES_ADMIN);
      const params = requestUrl.searchParams;
      const from = params.get('from') ?? '';
      const to = params.get('to') ?? '';
      return serialize(
        await listRateRestrictionMatrix({
          from,
          to,
          roomTypeId: params.get('roomTypeId') ?? undefined,
          ratePlanId: params.get('ratePlanId') ?? undefined,
        }),
      );
    });
  }

  @Post("api/master/rate-restrictions/cell")
  @HttpCode(200)
  post_cell(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertMasterDataWrite(session, PERMISSIONS.RATES_ADMIN);
      const body = cellSchema.parse(httpReq.body == null || httpReq.body === '' ? {} : httpReq.body);
      return serialize(await upsertRateRestrictionCell(body));
    });
  }

  @Post("api/master/rate-restrictions/bulk")
  @HttpCode(200)
  post_bulk(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertMasterDataWrite(session, PERMISSIONS.RATES_ADMIN);
      const body = bulkSchema.parse(httpReq.body == null || httpReq.body === '' ? {} : httpReq.body);
      return serialize(await bulkUpsertRateRestrictions(body));
    });
  }
}
