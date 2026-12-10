import { Controller, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { createProduct, listProducts } from '@/lib/services/stock.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const schema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  productType: z.enum(['SELLABLE', 'STOCK']).optional(),
  groupId: z.string().uuid().optional(),
  unit: z.string().optional(),
  price: z.number().optional(),
  currency: z.string().optional(),
  vatRate: z.number().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class StockProductsController {
  @Get("api/stock/products")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.STOCK_MANAGE);
    return serialize(await listProducts());
    });
  }

  @Post("api/stock/products")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.STOCK_MANAGE);
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return serialize(await createProduct(body));
    });
  }
}
