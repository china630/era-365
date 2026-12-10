import { Controller, HttpCode, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { updateProduct } from '@/lib/services/stock.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const schema = z.object({
  name: z.string().min(1).optional(),
  productType: z.enum(['SELLABLE', 'STOCK']).optional(),
  unit: z.string().optional(),
  price: z.number().nullable().optional(),
  currency: z.string().nullable().optional(),
  vatRate: z.number().nullable().optional(),
  active: z.boolean().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class StockProductsIdController {
  @Patch("api/stock/products/:id")
  @HttpCode(200)
  patch_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.STOCK_MANAGE);
    const { id } = httpReq.params;
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return serialize(await updateProduct(id, body));
    });
  }
}
