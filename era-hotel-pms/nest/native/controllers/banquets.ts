import { Controller, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { createBanquetEvent, listBanquetEvents, listBanquetMeta } from '@/lib/services/banquet.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const createSchema = z.object({
  eventName: z.string().min(1),
  saloonId: z.string().uuid(),
  menuPackageId: z.string().uuid().optional(),
  reservationId: z.string().uuid().optional(),
  eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  pax: z.number().int().positive(),
  advanceAmount: z.number().nonnegative().optional(),
  contactName: z.string().optional(),
  notes: z.string().optional(),
  referenceNo: z.string().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class BanquetsController {
  @Get("api/banquets")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.BANQUETS_READ);

    const url = requestUrl;
    const status = url.searchParams.get('status') ?? undefined;
    const fromStr = url.searchParams.get('from');
    const toStr = url.searchParams.get('to');

    const [meta, events] = await Promise.all([
      listBanquetMeta(),
      listBanquetEvents({
        status,
        from: fromStr ? new Date(fromStr) : undefined,
        to: toStr ? new Date(toStr) : undefined,
      }),
    ]);

    return serialize({ ...meta, events });
    });
  }

  @Post("api/banquets")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.BANQUETS_WRITE);
    const body = createSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));

    const created = await createBanquetEvent({
      ...body,
      eventDate: new Date(body.eventDate),
    });

    return serialize(created);
    });
  }
}
