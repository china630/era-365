import { Controller, HttpException, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { listConciergeProducts, listConciergeOrders, bookConciergeOrder, completeConciergeOrder, createConciergeProduct } from '@/lib/services/concierge.service';
import { assertActiveHotelLookupCode } from '@/lib/services/master-data.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const bookSchema = z.object({
  guestId: z.string().uuid(),
  productId: z.string().uuid(),
  reservationId: z.string().uuid().optional(),
  scheduledAt: z.coerce.date().optional(),
  notes: z.string().optional(),
});

const createProductSchema = z.object({
  action: z.literal('createProduct'),
  code: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(200),
  category: z.string().trim().min(1),
  price: z.number().nonnegative(),
  supplierName: z.string().trim().max(200).optional(),
  commissionPct: z.number().min(0).max(100).optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class ConciergeController {
  @Get("api/concierge")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.CONCIERGE_READ);
    const guestId = requestUrl.searchParams.get('guestId') ?? undefined;
    const view = requestUrl.searchParams.get('view');
    if (view === 'orders') {
      return serialize(await listConciergeOrders(guestId));
    }
    return serialize(await listConciergeProducts());
    });
  }

  @Post("api/concierge")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.CONCIERGE_WRITE);
    const body = (httpReq.body == null || httpReq.body === "" ? {} : httpReq.body);
    if (body.action === 'complete') {
      return serialize(await completeConciergeOrder(body.orderId));
    }
    if (body.action === 'createProduct') {
      const { action: _action, ...input } = createProductSchema.parse(body);
      await assertActiveHotelLookupCode('CONCIERGE_CATEGORY', input.category);
      throw new HttpException(serialize(
          await createConciergeProduct({
            ...input,
            code: input.code.toUpperCase(),
            supplierName: input.supplierName || undefined,
          }),
        ), 201);
    }
    throw new HttpException(serialize(await bookConciergeOrder(bookSchema.parse(body))), 201);
    });
  }
}
